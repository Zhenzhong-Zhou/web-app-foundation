import { Injectable } from '@nestjs/common';

import { outsideTenantContext } from '../../database/tenant-context';

/**
 * What a module does once an organization's new time zone has committed
 * (ADR-095, E13): stock fills the codes' kept facts again, which the change
 * set back (S11a). Core may not import a module, so the module registers
 * here, as ExportContributions has it (ADR-071).
 */
@Injectable()
export class TimeZoneChanges {
  private readonly listeners: ((organizationId: string) => void)[] = [];

  register(listener: (organizationId: string) => void): void {
    this.listeners.push(listener);
  }

  /**
   * After the commit, never inside the change's transaction. Each listener
   * runs outside the request's tenant context, which still holds the old
   * zone, and starts work it does not wait for.
   */
  changed(organizationId: string): void {
    outsideTenantContext(() => {
      for (const listener of this.listeners) listener(organizationId);
    });
  }
}

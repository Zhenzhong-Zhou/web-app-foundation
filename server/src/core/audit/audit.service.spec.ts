import { Logger } from '@nestjs/common';

import { reportFault } from '../../common/faults/tracker';
import type { TenantDb } from '../../database/tenant-db.service';
import { AuditService } from './audit.service';
import { AUDIT_ACTIONS } from './audit-actions';

vi.mock('../../common/faults/tracker', () => ({ reportFault: vi.fn() }));

/**
 * The rows a controller writes once its save has committed, Report sold's
 * sale and a void's cancel: each with the request's IP and user agent, and
 * a failed write logged and reported, never failing the request whose save
 * stands (second review 2-7).
 */
describe('AuditService.recordAllAfter', () => {
  const entry = { actorId: 'user-1', action: AUDIT_ACTIONS.ORDER_SHIPPED };

  it('writes every row in one statement, each with the request’s IP and user agent', async () => {
    const insertAll = vi.fn().mockResolvedValue(undefined);
    const audit = new AuditService({ insertAll } as unknown as TenantDb);

    await audit.recordAllAfter([entry, entry], {
      ip: '203.0.113.7',
      userAgent: 'Firefox',
    });

    expect(insertAll).toHaveBeenCalledTimes(1);
    expect(insertAll.mock.calls[0][1]).toEqual([
      expect.objectContaining({ ip: '203.0.113.7', userAgent: 'Firefox' }),
      expect.objectContaining({ ip: '203.0.113.7', userAgent: 'Firefox' }),
    ]);
  });

  it('logs and reports a failed write, and resolves all the same', async () => {
    const failed = new Error('the database went away');
    const audit = new AuditService({
      insertAll: vi.fn().mockRejectedValue(failed),
    } as unknown as TenantDb);
    const error = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    await expect(audit.recordAllAfter([entry], {})).resolves.toBeUndefined();

    expect(error).toHaveBeenCalledWith(
      'Audit write failed: Error: the database went away',
    );
    expect(reportFault).toHaveBeenCalledWith(failed, {
      failed: 'an audit write',
    });
    error.mockRestore();
  });
});

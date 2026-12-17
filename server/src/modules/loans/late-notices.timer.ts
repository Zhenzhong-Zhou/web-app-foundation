import { Injectable } from '@nestjs/common';

import { HourlyTimer } from '../../common/hourly-timer';
import { LateNoticesService } from './late-notices.service';

/**
 * Tells who may take back, give back or move the day when a lent or
 * borrowed record turns late (ADR-099, R14), or a consignment record
 * passes its next report's day (amended, R15), by ADR-085's timer. The
 * claim on each record keeps two instances from telling it twice.
 */
@Injectable()
export class LateNoticesTimer extends HourlyTimer {
  constructor(private readonly notices: LateNoticesService) {
    super();
  }

  protected async run(): Promise<void> {
    await this.notices.check();
  }
}

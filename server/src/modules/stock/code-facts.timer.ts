import { Injectable } from '@nestjs/common';

import { HourlyTimer } from '../../common/hourly-timer';
import { CodeFactsUpkeepService } from './code-facts-upkeep.service';

/**
 * Keeps the codes' kept facts whole (ADR-095): fills what is not filled,
 * renews the rows past their day, and compares what was written since
 * the last pass. Two instances at once each write the rows the one rule
 * gives, under the codes' locks; a fill the other began since never marks
 * an organization filled.
 */
@Injectable()
export class CodeFactsTimer extends HourlyTimer {
  constructor(private readonly upkeep: CodeFactsUpkeepService) {
    super();
  }

  protected async run(): Promise<void> {
    await this.upkeep.pass();
  }
}

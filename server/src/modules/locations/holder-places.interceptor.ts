import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { from, type Observable, switchMap } from 'rxjs';

import { locations, partners } from '../../database/schema';
import { getTenantContext } from '../../database/tenant-context';
import { TenantDb } from '../../database/tenant-db.service';
import {
  heldAmong,
  HOLDER_COLUMNS,
  movesByRecord,
  PARTNER_OF_PLACE,
} from './holder-places';
import { CHECKS_HOLDER_PLACES_ITSELF, placeIdsOf } from './place-fields';

/**
 * The guard on a holder's place (ADR-099, R1; #874's 54): every route
 * that takes a place refuses one that stands for a holder, here, at the
 * request's edge, so a new route cannot forget it. An interceptor, so it
 * runs after every guard, the throttler, the session, CSRF, the route's
 * permissions and a route's own (Adjust's, a licence override's): a
 * person who may not act is refused as such and never told whom a place
 * stands for. Before the body is validated and before the route reads
 * its document, so the refusal is in R1's words whatever else is wrong
 * with the request (F55, F57).
 *
 * Every place the request names, at any depth, in one statement; none
 * when it names none. A place's holder is set as the place is made and
 * never changed, so what is read here still holds inside the route's own
 * transaction. Under every move, the stock module's backstop stays
 * (`assertUsableLeaf`).
 */
@Injectable()
export class HolderPlacesInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenantDb: TenantDb,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const ids = this.placesOf(context);
    if (ids.length === 0) return next.handle();
    return from(this.refuseHeld(ids)).pipe(switchMap(() => next.handle()));
  }

  /** The places the request names, none for a route that checks its own. */
  private placesOf(context: ExecutionContext): string[] {
    if (
      context.getType() !== 'http' ||
      this.reflector.getAllAndOverride<boolean>(CHECKS_HOLDER_PLACES_ITSELF, [
        context.getHandler(),
        context.getClass(),
      ]) ||
      // A route with no organization has no place of one to read.
      !getTenantContext()
    ) {
      return [];
    }
    const req = context.switchToHttp().getRequest<Request>();
    return placeIdsOf({
      method: req.method,
      route: routeOf(req),
      params: req.params,
      query: req.query,
      body: req.body as unknown,
    });
  }

  private async refuseHeld(ids: string[]): Promise<void> {
    const [held] = await this.tenantDb.selectJoinedLeft(
      locations,
      partners,
      PARTNER_OF_PLACE,
      HOLDER_COLUMNS,
      heldAmong(ids),
      { limit: 1 },
    );
    if (held) throw movesByRecord(held);
  }
}

/** The route matched, as the API document writes it: `:id` as `{id}`. */
function routeOf(req: Request): string {
  const path = (req.route as { path?: unknown } | undefined)?.path;
  return typeof path === 'string' ? path.replace(/:(\w+)/g, '{$1}') : '';
}

import { SetMetadata } from '@nestjs/common';

/**
 * The fields of a request that name a place, and the routes that take one
 * and are left as they are: the one home the guard on a holder's place
 * reads (ADR-099, R1; #874's 54), and the route walk holds every route
 * to (F57, `test/holder-places.e2e-spec.ts`). A field is named here by
 * its name, wherever it is: a path's or a query's parameter, or a body's
 * property at any depth.
 */
export const PLACE_FIELDS: ReadonlySet<string> = new Set([
  'fromLocationId',
  'toLocationId',
  'locationId',
  'deliverToId',
  'sendBackToId',
  'sourceLocationId',
  'parentId',
  'askedLocationId',
]);

/**
 * Reads that take a place as a filter, as `METHOD path where:field`: a
 * holder's place may be chosen, and its stock read, as at any place.
 */
export const PLACES_READ_AS_IS: readonly string[] = [
  'GET /v1/stock/movements query:locationId',
  'GET /v1/stock/movements/export query:locationId',
  'GET /v1/stock/by-code query:locationId',
  'GET /v1/stock/by-code/counts query:locationId',
  'GET /v1/stock/by-code/export query:locationId',
  'GET /v1/stock/by-code/{variantId}/places query:locationId',
  'GET /v1/stock/by-lot query:locationId',
  'GET /v1/stock/by-lot/counts query:locationId',
  'GET /v1/stock/by-lot/export query:locationId',
];

/** A field named as a place's that is not one: a category's parent. */
export const NOT_A_PLACE: readonly string[] = [
  'POST /v1/products/categories body:parentId',
  'PATCH /v1/products/categories/{id} body:parentId',
];

const LEFT_AS_THEY_ARE: ReadonlySet<string> = new Set([
  ...PLACES_READ_AS_IS,
  ...NOT_A_PLACE,
]);

export const CHECKS_HOLDER_PLACES_ITSELF = 'locations:checksHolderPlacesItself';

/**
 * A route that refuses a holder's place itself, in words of its own, so
 * the guard leaves it: Locations' own, where such a place is kept by its
 * records, and Move to another lot, which names the records the lot is
 * lent on (S2a).
 */
export const ChecksHolderPlacesItself = () =>
  SetMetadata(CHECKS_HOLDER_PLACES_ITSELF, true);

/** A request as the guard reads it, its route as the API document names it. */
export interface PlaceRequest {
  method: string;
  /** `/v1/orders/{id}/shipments`, as `server/openapi.json` writes it. */
  route: string;
  params?: unknown;
  query?: unknown;
  body?: unknown;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Every place a request names, once each: the uuid-shaped values of the
 * fields above, at any depth, `[]` for each array a field is inside, as
 * the route walk names them; a field a route leaves as it is, never.
 * Read before validation, so anything else is left to the route's own
 * refusal. A walk by a stack, not by recursion, so a body nested deep
 * costs no more than its size.
 */
export function placeIdsOf(request: PlaceRequest): string[] {
  const ids = new Set<string>();
  const route = `${request.method.toUpperCase()} ${request.route}`;
  const parts = [
    ['path', request.params],
    ['query', request.query],
    ['body', request.body],
  ] as const;

  for (const [where, value] of parts) {
    const stack: { value: unknown; at: string }[] = [{ value, at: '' }];
    for (let each = stack.pop(); each; each = stack.pop()) {
      if (Array.isArray(each.value)) {
        for (const item of each.value) {
          stack.push({ value: item, at: `${each.at}[]` });
        }
        continue;
      }
      if (each.value === null || typeof each.value !== 'object') continue;
      for (const [name, field] of Object.entries(each.value)) {
        const at = each.at ? `${each.at}.${name}` : name;
        if (
          PLACE_FIELDS.has(name) &&
          !LEFT_AS_THEY_ARE.has(`${route} ${where}:${at}`)
        ) {
          for (const id of Array.isArray(field) ? field : [field]) {
            if (typeof id === 'string' && UUID.test(id)) ids.add(id);
          }
        }
        stack.push({ value: field, at });
      }
    }
  }
  return [...ids];
}

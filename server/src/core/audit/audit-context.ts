import { AsyncLocalStorage } from 'node:async_hooks';

import type { AuditField } from './audit-fields';

/**
 * Declared keys to their values (ADR-076): one AUDIT_FIELDS does not name
 * fails to compile here, as an undeclared action does. A payload, as
 * AuditService.record takes it.
 */
export type FieldValues = Partial<Record<AuditField, unknown>>;

const storage = new AsyncLocalStorage<{
  previous: FieldValues;
  context: FieldValues;
  unchanged: boolean;
}>();

/**
 * Opens a store for this request.
 *
 * enterWith rather than run: next.handle() returns a cold observable, so the
 * route handler executes when Nest subscribes — after intercept has returned,
 * and outside any run() callback. The store would be gone before the service
 * ever called recordPrevious.
 *
 * enterWith sets it for the current async context and everything downstream of
 * it, which is the rest of the request. This is why nestjs-cls does the same.
 */
export function enterAuditContext(): void {
  storage.enterWith({ previous: {}, context: {}, unchanged: false });
}

/**
 * Records what a field was before the handler changed it.
 *
 * Called by the service, which is the only place that has the old row — the
 * interceptor runs after the handler and never sees it. Async-local rather
 * than a parameter, for the same reason the tenant is: threading it through
 * every signature would make the audit log a concern of code that has no
 * other interest in it.
 *
 * A no-op outside a request, so a seed script or a test calling a service
 * directly needs no special case.
 */
export function recordPrevious(values: FieldValues): void {
  const store = storage.getStore();
  if (!store) return;

  // Merged rather than replaced: a handler that updates a header and a line
  // calls this twice, and the second should not erase the first.
  Object.assign(store.previous, values);
}

/**
 * Records a value the row needs that the request body does not carry.
 *
 * A receipt's body says how much and where; which item it was is on the
 * order line, which only the service loads. Without it the log reads "15
 * received" on an order of six lines. Stored as given: mostly a bare
 * value, which describes the thing acted on and did not change; or a
 * change worked out only in the service, as `{ from, to }`, as Lot updated
 * records what Edit lot details changed (#687; review 65).
 *
 * The same allow-list discipline as `fields` (ADR-018) applies, enforced by
 * the caller: a catalogue code or a quantity, never a note or anything that
 * names a person.
 */
export function recordContext(values: FieldValues): void {
  const store = storage.getStore();
  if (!store) return;

  Object.assign(store.context, values);
}

/**
 * A field a save changed, `{ from, to }` under its audit key, for
 * recordContext; nothing where it was not sent or stayed as it was.
 */
export function fromTo(
  key: AuditField,
  from: unknown,
  to: unknown,
): FieldValues {
  return to === undefined || to === from ? {} : { [key]: { from, to } };
}

/**
 * Records that the handler wrote nothing, so the request leaves no row.
 *
 * For a save the payload cannot judge: a field kept out of the log by name,
 * as free text is (ADR-018), saved again as it was, or a body with nothing
 * in it. Only the service knows nothing was written.
 */
export function recordUnchanged(): void {
  const store = storage.getStore();
  if (store) store.unchanged = true;
}

export function takeUnchanged(): boolean {
  return storage.getStore()?.unchanged ?? false;
}

export function takeContext(): FieldValues | undefined {
  const context = storage.getStore()?.context;
  return context && Object.keys(context).length > 0 ? context : undefined;
}

export function takePrevious(): FieldValues | undefined {
  const previous = storage.getStore()?.previous;
  return previous && Object.keys(previous).length > 0 ? previous : undefined;
}

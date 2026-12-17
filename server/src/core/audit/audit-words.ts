import type { Locale } from '../../common/locales';
import { canonicalTimeZone, cityOf, dayIn } from '../../common/today';
import {
  joinList,
  t,
  type Translatable,
  translate,
} from '../../i18n/translate';
import {
  type Permission,
  PERMISSION_DESCRIPTIONS,
  quotedLine,
} from '../authorization/permissions';
import { fieldOf, KIND_WORDS, ROLE_NAMES, WORDS } from './audit-fields';
import {
  ACTION_NAMES,
  CONSIGNMENT_ACTION_NAMES,
  CONSIGNMENT_RECORD_TYPE,
  RESOURCE_TYPE_NAMES,
} from './audit-names';
import {
  isChange,
  REFERENCE_KINDS,
  type ReferenceKind,
  UUID,
} from './audit-references';
import type {
  AuditDetail,
  AuditLink,
  AuditValue,
} from './dto/audit-response.dto';

export interface AuditWords {
  actionName: string;
  resourceTypeName: string | null;
  details: AuditDetail[];
}

/**
 * Who an entry is worded for: their language; the organization's zone,
 * whose days a filter on moments names (ADR-072); and who is reading, so
 * a filter on them reads as "you" (ADR-076).
 */
export interface Reading {
  locale: Locale;
  timeZone: string;
  readerId: string | null;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

function isNamed(value: unknown): value is { id: string; label: unknown } {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    'id' in value &&
    'label' in value &&
    typeof value.id === 'string'
  );
}

/**
 * Words an audit entry in one language (ADR-076): its action, the kind of
 * record it is about, and each recorded field. No UUID, no code name and
 * no stored code reaches the result: a reference reads as its name, or as
 * its kind in words when it has none.
 */
export function wordEntry(
  entry: {
    action: string;
    resourceType: string | null;
    payload: Record<string, unknown> | null;
  },
  reading: Reading,
): AuditWords {
  const { locale } = reading;
  const say = (message: Translatable) => translate(message, locale);

  // A consignment record reads as one, where a loan reads Lent record
  // (ADR-099, amended, R11): its rows carry its kind.
  const consignment =
    entry.resourceType === 'lent_record' &&
    entry.payload?.recordKind === 'consignment';
  const type = consignment
    ? CONSIGNMENT_RECORD_TYPE
    : entry.resourceType
      ? (RESOURCE_TYPE_NAMES[entry.resourceType] ?? WORDS.typeRecord)
      : null;
  const consignmentAction = consignment
    ? CONSIGNMENT_ACTION_NAMES[entry.action as keyof typeof ACTION_NAMES]
    : undefined;

  return {
    actionName: consignmentAction
      ? say(consignmentAction)
      : actionNameOf(entry.action, locale),
    resourceTypeName: type ? say(type) : null,
    details: detailsOf(entry.payload, reading),
  };
}

function detailsOf(
  payload: Record<string, unknown> | null,
  reading: Reading,
): AuditDetail[] {
  const { locale } = reading;
  if (!payload) return [];
  const say = (message: Translatable) => translate(message, locale);
  const details: AuditDetail[] = [];
  const entries = Object.entries(payload);

  for (const [key, value] of entries) {
    // A move between lots records which lot change it was beside its
    // reason, and reads as that action alone, "Reason: Moved to another
    // lot", as its row on Movements does (ADR-094, U1).
    if (key === 'reason' && 'lotChange' in payload) continue;
    const field = say(fieldOf(key)?.name ?? WORDS.detail);

    if (key !== 'filters' && isChange(value)) {
      // A form sends every field it shows: a value that did not move is
      // not news beside the one that did, whatever order its keys came in
      // and however its decimals were written, 20 or 20.0000.
      if (sameValue(value.from, value.to)) continue;
      details.push({
        field,
        changed: true,
        from: valueOf(key, value.from, reading),
        value: valueOf(key, value.to, reading),
      });
    } else {
      const said = valueOf(key, value, reading);
      // An empty field sent beside the others, "Collected by" left blank,
      // says nothing: a field named with no value reads as broken.
      if (said === null && fieldOf(key)?.read === 'text') continue;
      details.push({
        field,
        changed: false,
        from: null,
        value: said,
      });
    }
  }

  // Every field recorded, and none moved: rows from before the interceptor
  // skipped such saves.
  if (details.length === 0 && entries.length > 0) {
    details.push({
      field: say(WORDS.noChanges),
      changed: false,
      from: null,
      value: null,
    });
  }
  return details;
}

/** A decimal written as text, 20.0000 or 20, the same number however written. */
const DECIMAL = /^-?\d+(\.\d+)?$/;

/**
 * Whether two recorded values say the same: objects by their keys in any
 * order, a decimal by its number, as Postgres keeps 20.0000 and a form
 * sends 20.
 */
function sameValue(a: unknown, b: unknown): boolean {
  const canonical = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(canonical);
    if (value !== null && typeof value === 'object') {
      return Object.fromEntries(
        Object.entries(value)
          .filter(([, inner]) => inner !== undefined)
          .sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))
          .map(([key, inner]) => [key, canonical(inner)]),
      );
    }
    if (
      typeof value === 'string' &&
      DECIMAL.test(value) &&
      value.includes('.')
    ) {
      return value.replace(/\.?0+$/, '');
    }
    return value;
  };
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}

/** A value in words, or null for none. */
function valueOf(
  key: string,
  value: unknown,
  reading: Reading,
): AuditValue | null {
  const { locale, timeZone } = reading;
  const say = (message: Translatable) => translate(message, locale);
  const read = fieldOf(key)?.read ?? 'text';

  if (typeof read === 'object' && 'file' in read) {
    if (read.file) return { text: say(read.file) };
    return { text: say(value ? WORDS.logoReplaced : WORDS.logoRemoved) };
  }
  if (value === null || value === undefined || value === '') return null;

  // Before references: a member's roles are a list of them, and one
  // alone reads, and links, as itself.
  if (Array.isArray(value) && value.length === 1) {
    return valueOf(key, value[0], reading);
  }
  if (Array.isArray(value)) {
    const parts = value
      .map((item) => valueOf(key, item, reading)?.text)
      .filter((text): text is string => Boolean(text));
    return parts.length > 0 ? { text: joinList(parts, locale) } : null;
  }
  if (read === 'reference' || isNamed(value)) {
    return referenceOf(key, value, reading);
  }
  if (typeof value === 'object') {
    return {
      text: objectText(value as Record<string, unknown>, reading),
    };
  }
  // A payload is JSON: what is left is a string, a number or a boolean.
  if (
    typeof value !== 'string' &&
    typeof value !== 'number' &&
    typeof value !== 'boolean'
  ) {
    return null;
  }

  const raw = String(value);
  if (typeof read === 'object' && 'set' in read) {
    const word = read.set[raw];
    return { text: word ? say(word) : raw };
  }
  switch (read) {
    case 'boolean':
      return {
        text: say(raw === 'true' ? WORDS.yes : WORDS.no),
      };
    case 'language':
      return { text: displayName(locale, 'language', raw) };
    case 'country':
      return { text: displayName(locale, 'region', raw) };
    case 'timeZone':
      return { text: zoneLabel(locale, raw) };
    case 'action': {
      const name = ACTION_NAMES[raw as keyof typeof ACTION_NAMES];
      return { text: name ? say(name) : raw };
    }
    case 'permission':
      // Its line, quoted, so lines with commas of their own read apart.
      return {
        text:
          raw in PERMISSION_DESCRIPTIONS
            ? say(quotedLine(raw as Permission))
            : raw,
      };
  }
  if (UUID.test(raw)) return { text: say(KIND_WORDS.record) };
  if (MOMENT.test(raw) && read !== 'day' && read !== 'dayAfter') {
    return { text: raw, at: raw };
  }
  if (DAY.test(raw) || MOMENT.test(raw)) {
    // A range's end is the start of the day after its last (ADR-057): the
    // person chose the day before it.
    const day =
      read === 'dayAfter'
        ? dayBefore(dayOf(raw, timeZone))
        : dayOf(raw, timeZone);
    return { text: day, day };
  }
  return { text: raw };
}

/**
 * The day a value names. A day held as a moment: before ADR-052, its UTC
 * midnight; on a list of moments' filter, the organization's midnight
 * (ADR-072), which in Shanghai falls on the UTC day before.
 */
function dayOf(raw: string, timeZone: string): string {
  if (DAY.test(raw)) return raw;
  return raw.endsWith('T00:00:00.000Z')
    ? raw.slice(0, 10)
    : dayIn(timeZone, raw);
}

/** The calendar day before a YYYY-MM-DD day (ADR-052). */
function dayBefore(day: string): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/**
 * A reference: its name, linked; or, when it names nothing (an old row, or
 * a person, whom the log never names), its kind in words.
 */
function referenceOf(
  key: string,
  value: unknown,
  reading: Reading,
): AuditValue | null {
  const { locale, readerId } = reading;
  const say = (message: Translatable) => translate(message, locale);
  const kind: ReferenceKind =
    REFERENCE_KINDS[key as keyof typeof REFERENCE_KINDS] ?? 'record';
  const id = isNamed(value)
    ? value.id
    : typeof value === 'string' && UUID.test(value)
      ? value
      : null;
  const label = isNamed(value) ? value.label : null;

  let text: string;
  if (typeof label === 'string' && label !== '') {
    const role =
      kind === 'role'
        ? (ROLE_NAMES as Partial<Record<string, Translatable>>)[label]
        : undefined;
    text = role ? say(role) : label;
  } else if (id === null && typeof value === 'string') {
    text = value;
  } else if (kind === 'person' && id !== null && id === readerId) {
    // The reader themselves, as on Your activity: never their name.
    text = say(WORDS.you);
  } else {
    text = say(KIND_WORDS[kind]);
  }

  return { text, link: linkOf(kind, id, value) };
}

/**
 * Where a reference links: its own record; a shipment, which has no page,
 * its order, by the id stored beside it, so a row written before that is
 * plain text; a person, a record of no stated kind, and a pick list,
 * whose PDF its order's Shipments tab opens and whose entry sits under
 * that order already (ADR-097, R15), nowhere.
 */
function linkOf(
  kind: ReferenceKind,
  id: string | null,
  value: unknown,
): AuditLink | null {
  if (kind === 'shipment') {
    const orderId = isNamed(value) && 'orderId' in value ? value.orderId : null;
    return typeof orderId === 'string' && UUID.test(orderId)
      ? { kind: 'order', id: orderId }
      : null;
  }
  if (
    id === null ||
    kind === 'person' ||
    kind === 'record' ||
    kind === 'pick_list'
  ) {
    return null;
  }
  return { kind, id };
}

/** An object's own fields, each named and worded, on one line. */
function objectText(value: Record<string, unknown>, reading: Reading): string {
  const { locale } = reading;
  const say = (message: Translatable) => translate(message, locale);
  return (
    // eslint-disable-next-line no-restricted-syntax -- a record's fields, each named, "From 2026-10-01, To 2026-10-07", not names in a list
    Object.entries(value)
      // A filter on a list is shown by what it filters, never as the list's
      // own id, which the row already names.
      .filter(([key]) => key !== 'id')
      .map(([key, inner]) => {
        const text = valueOf(key, inner, reading)?.text;
        if (!text) return null;
        // A line reads as its item first, then its other fields.
        return key === 'lineId' || key === 'variantId'
          ? text
          : `${say(fieldOf(key)?.name ?? WORDS.detail)} ${text}`;
      })
      .filter((part): part is string => part !== null)
      .join(', ')
  );
}

function displayName(
  locale: Locale,
  type: 'language' | 'region',
  code: string,
): string {
  try {
    return new Intl.DisplayNames([locale], { type }).of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * A zone as people read it (ADR-072), as the client's zoneLabel says it:
 * its generic name in the reader's language, then the city its id ends
 * in, after a dash, "Pacific Time (Canada) — Vancouver". Never the city in
 * brackets: ICU's own name can carry some, as Vancouver's has in winter
 * since British Columbia stayed on UTC−7 (#343). Under its current name,
 * so an older one the request sent reads as the zone does now; the id
 * itself when Intl cannot name it.
 */
export function zoneLabel(locale: Locale, zone: string): string {
  const current = canonicalTimeZone(zone);
  if (!current) return zone;
  try {
    const named = (style: 'longGeneric' | 'long') =>
      new Intl.DateTimeFormat(locale, {
        timeZone: current,
        timeZoneName: style,
      })
        .formatToParts(new Date())
        .find((part) => part.type === 'timeZoneName')?.value;
    const generic = named('longGeneric');
    // An offset is no name, "GMT+00:00" for UTC: its long name says it in
    // words, "Coordinated Universal Time", as the client's does.
    const name =
      generic && /^(GMT|UTC)([+−-]|$)/.test(generic) ? named('long') : generic;
    if (!name) return zone;
    const city = cityOf(current);
    return translate(
      t(
        { id: 'audit.value.timeZone', defaultMessage: '{zone} — {city}' },
        { zone: name, city },
      ),
      locale,
    );
  } catch {
    return zone;
  }
}

/** An action's name in one language, for the audit log's filter. */
export function actionNameOf(action: string, locale: Locale): string {
  const name = ACTION_NAMES[action as keyof typeof ACTION_NAMES];
  return translate(name ?? WORDS.detail, locale);
}

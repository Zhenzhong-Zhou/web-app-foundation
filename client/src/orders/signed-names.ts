import { hasCode } from '../lib/api';

/** The names signed on a pick list, as typed (ADR-097, R16). */
export interface SignedNames {
  pickedBy: string;
  checkedBy: string;
}

export type SignedNameField = keyof SignedNames;

/**
 * The field a refusal of the names is about, by its code (R16, S33a):
 * Picked by missing, or Checked by missing or the same name; null for any
 * other refusal.
 */
export function refusedName(errorCode: string | null): SignedNameField | null {
  if (hasCode(errorCode, 'picked_by_needed')) return 'pickedBy';
  if (
    hasCode(errorCode, 'checked_by_needed') ||
    hasCode(errorCode, 'checked_by_same_person')
  ) {
    return 'checkedBy';
  }
  return null;
}

import { type RefObject, useState } from 'react';

/**
 * How focus reaches a field's visible control: the element with this id,
 * for a control that takes no ref, as a picker's input carries the
 * picker's id; or the control's handle, as MUI Select's, whose focus() is
 * its box, never its hidden input (#310).
 */
export type FieldFocus = string | RefObject<{ focus: () => void } | null>;

/** What a check found: under each field refused, what it needs. */
export type FieldMessages<Field extends string> = Partial<
  Record<Field, string>
>;

/** A form's own check, as useFormCheck holds it. */
export interface FormCheck<Field extends string> {
  /** What is said under each field, until that field changes. */
  messages: FieldMessages<Field>;
  /**
   * Sets the messages whole from what was found, and focuses the first
   * field refused, in the form's order. True when nothing was found and
   * the form may be sent.
   */
  check: (found: FieldMessages<Field>) => boolean;
  /** One message found outside the check, said and focused. */
  refuse: (field: Field, message: string) => void;
  /** Clears the fields named, once each changes; the others stay. */
  clear: (...fields: Field[]) => void;
  /** Clears every message, as a dialog closes. */
  reset: () => void;
}

/**
 * An entry the browser holds but cannot read (`validity.badInput`), as a
 * date typed in part or a number with a letter in it, in the field with
 * this id: its value reads as empty, so a form that checks itself
 * (`noValidate`) refuses it at its field, never sending it as nothing
 * (the design language's "Refusals at their field"). False for a field
 * that is not an input, or not there.
 */
export function unreadableEntry(id: string): boolean {
  const field = document.getElementById(id);
  return field instanceof HTMLInputElement && field.validity.badInput;
}

function focusOn(focus: FieldFocus) {
  if (typeof focus === 'string') document.getElementById(focus)?.focus();
  else focus.current?.focus();
}

/**
 * A form that checks itself (`noValidate`; the design language's "Refusals
 * at their field", #310): Receive stock's own check, moved out so every
 * form says the same thing the same way. The browser's own check focused a
 * select's hidden input, in the browser's language, and said nothing a
 * screen reader could place.
 *
 * `fields` names each field the form checks, in the order they are on
 * screen, with how focus reaches it. A form works out what is missing and
 * gives it to `check`, which says each message under its field and puts
 * focus on the first; a field's own `onChange` calls `clear` for it.
 *
 * A field the server refuses is useFocusRefused's for now: no form on
 * this hook places one yet, and #310 adds it here when the first does
 * (review 28 of #818's).
 */
export function useFormCheck<Field extends string>(
  fields: Record<Field, FieldFocus>,
): FormCheck<Field> {
  const [messages, setMessages] = useState<FieldMessages<Field>>({});

  return {
    messages,
    check(found) {
      setMessages(found);
      const first = (Object.keys(fields) as Field[]).find(
        (field) => found[field],
      );
      if (first) focusOn(fields[first]);
      return !first;
    },
    refuse(field, message) {
      setMessages((current) => ({ ...current, [field]: message }));
      focusOn(fields[field]);
    },
    clear(...cleared) {
      setMessages((current) => ({
        ...current,
        ...Object.fromEntries(cleared.map((field) => [field, undefined])),
      }));
    },
    reset() {
      setMessages({});
    },
  };
}

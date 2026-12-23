import { useCallback, useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';

import type {
  CountSheetDetail,
  CountSheetLine,
  CountSheetLineEnvelope,
} from '../api/types.gen';
import { api, ApiError, messageFor } from '../lib/api';
import { toScaled } from '../lib/decimal';
import { groupedNumberMessage, toApiDecimal } from '../lib/format';

/** What is typed on a line and not on the sheet yet. */
export interface CountDraft {
  text: string;
  state: 'typing' | 'saving' | 'invalid' | 'refused';
  /** Why it is not saved, while `invalid` or `refused`. */
  message?: string;
  /** Refused as the sheet has changed since (409): read it again. */
  stale?: boolean;
  /**
   * An earlier send of this line failed, and may still have landed: the
   * next is sent whatever the line is thought to hold.
   */
  unsure?: boolean;
}

/** Lines by their id, each as its save answered it. */
type SavedLines = Record<string, CountSheetLine>;

/** What came of the last count left, for a screen reader to hear. */
export interface LastCount {
  lineId: string;
  /** Why it was not saved; null once saved. */
  message: string | null;
}

/** A line's field, for focus to reach it. */
export function countFieldId(lineId: string): string {
  return `count-${lineId}`;
}

/**
 * Focus on a line's field, once what asked for it, a dialog closing among
 * them, has left the page. The same line may be asked for again.
 */
export function useFocusOnCount(): (lineId: string) => void {
  // An object, so that asking again for one line is a change.
  const [asked, setAsked] = useState<{ lineId: string } | null>(null);
  useEffect(() => {
    if (asked) document.getElementById(countFieldId(asked.lineId))?.focus();
  }, [asked]);
  return useCallback((lineId: string) => setAsked({ lineId }), []);
}

/** Whether a count may be typed on this line now (J4). */
export function mayBeTyped(
  sheet: CountSheetDetail,
  line: CountSheetLine,
): boolean {
  return sheet.status === 'counting' && line.toCount;
}

/**
 * A count sheet's counts as they are typed (ADR-101, R3, R4): each line
 * saved as its field is left, what was typed kept until the server has it.
 * Held above the rows, so a phone turned, whose cards become a table,
 * keeps every one.
 *
 * One line's saves go one after another, so a figure corrected quickly
 * never lands before the one it corrects.
 */
export function useLineCounts(sheet: CountSheetDetail | null) {
  const intl = useIntl();
  const [drafts, setDrafts] = useState<Record<string, CountDraft>>({});
  // Each line as its last save answered it, and what was held as the read
  // now on its way was asked for.
  const [saved, setSaved] = useState<{
    now: SavedLines;
    asked: SavedLines | null;
  }>({ now: {}, asked: null });
  const [last, setLast] = useState<LastCount | null>(null);
  // Each line's save on its way, true once it is saved.
  const sends = useRef(new Map<string, Promise<boolean>>());

  // The sheet read again holds what was saved before it was asked for; a
  // save answered since may be missing from it. What was typed on a line
  // that can no longer be is dropped, so it never comes back if the line
  // is sent back later (J1).
  const [read, setRead] = useState(sheet);
  if (read !== sheet) {
    setRead(sheet);
    setSaved(({ now, asked }) => ({
      now: asked ? savedSince(now, asked) : {},
      asked: null,
    }));
    const open = new Set(
      sheet?.lines.flatMap((line) => (mayBeTyped(sheet, line) ? line.id : [])),
    );
    setDrafts((all) =>
      Object.fromEntries(Object.entries(all).filter(([id]) => open.has(id))),
    );
  }

  const lines = (sheet?.lines ?? []).map((line) => saved.now[line.id] ?? line);
  const sheetId = sheet?.id;

  /** Before the sheet is read again. */
  const asking = useCallback(
    () => setSaved(({ now }) => ({ now, asked: now })),
    [],
  );

  const type = useCallback((lineId: string, text: string) => {
    setDrafts((all) => ({
      ...all,
      [lineId]: { text, state: 'typing', unsure: all[lineId]?.unsure },
    }));
  }, []);

  /**
   * The field left, or Try again: what it holds is checked, then saved.
   * False where it holds what cannot be sent.
   */
  function leave(line: CountSheetLine): boolean {
    const draft = drafts[line.id];
    if (!draft || draft.state === 'saving') return true;
    if (draft.stale) return false;
    const { text } = draft;

    const typed = toApiDecimal(text);
    const invalid =
      typed === null
        ? groupedNumberMessage()
        : toScaled(typed) === null
          ? intl.formatMessage({
              id: 'countSheets.count.invalid',
              defaultMessage:
                'Type a number of zero or more, with up to 4 decimal places.',
            })
          : null;
    if (typed === null || invalid !== null) {
      setDrafts((all) => ({
        ...all,
        [line.id]: { ...draft, state: 'invalid', message: invalid ?? '' },
      }));
      setLast({ lineId: line.id, message: invalid });
      return false;
    }

    // Empty is Not counted, never zero (R4).
    const count = typed === '' ? null : typed;
    if (
      !draft.unsure &&
      !sends.current.has(line.id) &&
      sameCount(count, line.countedQuantity)
    ) {
      setDrafts((all) => without(all, line.id));
      return true;
    }

    setDrafts((all) => ({
      ...all,
      [line.id]: { text, state: 'saving', unsure: draft.unsure },
    }));
    const before = sends.current.get(line.id) ?? Promise.resolve(true);
    const own = before.then(() => send(line.id, count, text));
    sends.current.set(line.id, own);
    void own.then(() => {
      if (sends.current.get(line.id) === own) sends.current.delete(line.id);
    });
    return true;
  }

  async function send(
    lineId: string,
    countedQuantity: string | null,
    text: string,
  ): Promise<boolean> {
    try {
      const { line } = await api<CountSheetLineEnvelope>(
        `/count-sheets/${sheetId}/lines/${lineId}/count`,
        { method: 'PUT', body: JSON.stringify({ countedQuantity }) },
      );
      setSaved((all) => ({ ...all, now: { ...all.now, [lineId]: line } }));
      // Typed over meanwhile: that is saved when it is left.
      setDrafts((all) =>
        stillSending(all[lineId], text) ? without(all, lineId) : all,
      );
      setLast({ lineId, message: null });
      return true;
    } catch (caught) {
      const message = messageFor(caught);
      const stale = caught instanceof ApiError && caught.status === 409;
      setDrafts((all) => {
        const draft = all[lineId];
        if (!draft) return all;
        return {
          ...all,
          [lineId]: stillSending(draft, text)
            ? { text, state: 'refused', message, stale, unsure: true }
            : { ...draft, unsure: true },
        };
      });
      setLast({ lineId, message });
      return false;
    }
  }

  /**
   * Before Finish counting: a count typed and never left, as when a phone
   * turned took its field away, is saved now. The first line whose count
   * was refused holds it back, or null.
   */
  function heldBy(): string | null {
    for (const line of lines) {
      const draft = drafts[line.id];
      if (!draft || draft.state === 'saving') continue;
      if (draft.state !== 'typing' || !leave(line)) return line.id;
    }
    return null;
  }

  // The lines whose count is typed and not on its way.
  const unsaved = lines.flatMap((line) => {
    const draft = drafts[line.id];
    return draft && draft.state !== 'saving' ? line.id : [];
  });

  /**
   * Every save on its way, answered: the lines whose count is not saved,
   * those refused before this was asked among them.
   */
  async function settled(): Promise<string[]> {
    const answers = await Promise.all(
      [...sends.current].map(async ([id, sent]) => [id, await sent] as const),
    );
    const failed = answers.flatMap(([id, done]) => (done ? [] : id));
    return [...new Set([...unsaved, ...failed])];
  }

  // A stable way in for the rows, so a key typed on one line draws that
  // line again and not five hundred.
  const latest = useRef(leave);
  useEffect(() => {
    latest.current = leave;
  });
  const leaveLine = useCallback(
    (line: CountSheetLine) => void latest.current(line),
    [],
  );

  return {
    lines,
    drafts,
    last,
    unsaved,
    asking,
    type,
    leave: leaveLine,
    heldBy,
    settled,
  };
}

/** The lines saved since `asked` was held. */
function savedSince(now: SavedLines, asked: SavedLines): SavedLines {
  return Object.fromEntries(
    Object.entries(now).filter(([id, line]) => asked[id] !== line),
  );
}

function stillSending(draft: CountDraft | undefined, text: string): boolean {
  return draft?.state === 'saving' && draft.text === text;
}

function sameCount(one: string | null, other: string | null): boolean {
  if (one === null || other === null) return one === other;
  return toScaled(one) === toScaled(other);
}

function without<T>(all: Record<string, T>, id: string): Record<string, T> {
  return Object.fromEntries(Object.entries(all).filter(([key]) => key !== id));
}

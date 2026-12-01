/**
 * The obvious passwords (ADR-096, R2): what anyone would try first,
 * refused with no network, before the leak lookup and whether it is on or
 * off.
 *
 * The whole password is compared, never a word inside it: a long
 * passphrase that happens to hold the organization's name is a good one.
 * Case and spaces are ignored, and so are the digits and marks at the two
 * ends, so `Panivo2026!!` is read as `panivo`; a password of nothing but
 * digits and marks is read as its digits, and one of marks alone as it is.
 * What is left is obvious when it is:
 *
 * - one character, or a group of up to four, repeated to the end;
 * - a plain run of three or more: letters or digits in order, up or down,
 *   the digits going round from 9 to 0; the numbers counted up or down and
 *   written together (`123456789101112`); or the letter rows of the
 *   keyboard, typed along;
 * - the part of the person's email before the @, their own name, the
 *   organization's name, or the product's name; the person's and the
 *   organization's names also in pinyin where they hold Chinese, the full
 *   syllables pinyin.ts gives (王秀兰, `wangxiulan`), as a person whose
 *   name is in 汉字 types it on a Latin keyboard;
 * - one of WELL_KNOWN_PASSWORDS, below.
 */

import { namePinyin } from '../../common/pinyin';

/**
 * What is known of the person setting the password, each where the caller
 * has it, and the product's name, MAIL_FROM's (`MailBrand.name`), which is
 * all the server knows of it (ADR-096).
 */
export interface KnownNames {
  email?: string | null;
  name?: string | null;
  organizationName?: string | null;
  productName?: string | null;
}

/** Why a password is obvious; the refusal says the same for each. */
export type ObviousKind = 'repeated' | 'run' | 'name' | 'well-known';

/**
 * Well-known passwords of 15 characters or more, as people type them, at
 * most 100. Each is compared as a password is read, so `password1234567`
 * stands for every password read as `password`, and none is one that
 * repeats or runs, which the rules above refuse already.
 *
 * Source: written by hand for this repository, from what anyone would try
 * first where 15 characters are asked for: a common word with digits to
 * make up the length, a walk across the keyboard, a famous phrase, a
 * season or a month. No outside list is copied. Licence: the repository's
 * own, Apache-2.0. The leak lookup holds the long tail.
 */
export const WELL_KNOWN_PASSWORDS: readonly string[] = [
  // A common word, with digits to make up the length.
  'password1234567',
  'passw0rd1234567',
  'p@ssw0rd1234567',
  'passwordpassword',
  'mypassword12345',
  'newpassword1234',
  'secretpassword1',
  'masterpassword1',
  'changeme1234567',
  'letmein12345678',
  'welcome12345678',
  'iloveyou1234567',
  'iloveyouiloveyou',
  'trustno1trustno1',
  'admin1234567890',
  'administrator123',
  'default12345678',
  'guest1234567890',
  'test12345678901',
  'login1234567890',
  'access123456789',
  'helloworld12345',
  'opensesame12345',
  'sunshine1234567',
  'football1234567',
  'baseball1234567',
  'princess1234567',
  'superman1234567',
  'starwars1234567',
  'dragon123456789',
  'monkey123456789',
  'shadow123456789',
  'master123456789',
  'freedom12345678',
  'whatever1234567',
  'computer1234567',
  'internet1234567',
  'chocolate123456',
  'pokemon12345678',
  'batman123456789',
  // A walk across the keyboard, down its columns or in pairs.
  'qweasdzxc123456',
  '1qaz2wsx3edc4rfv',
  '1qaz2wsx3edc4rfv5tgb',
  '1qazxsw23edcvfr4',
  '1qaz@wsx#edc$rfv',
  'zaq12wsxcde34rfv',
  '1q2w3e4r5t6y7u8i',
  '1q2w3e4r5t6y7u8i9o0p',
  'q1w2e3r4t5y6u7i8',
  'q1w2e3r4t5y6u7i8o9p0',
  '1234qwerasdfzxcv',
  'qazwsxedcrfvtgb',
  'qazwsxedcrfvtgbyhnujm',
  // A famous phrase.
  'correcthorsebatterystaple',
  'thequickbrownfox',
  'thequickbrownfoxjumpsoverthelazydog',
  'youshallnotpass',
  'maytheforcebewithyou',
  'wubbalubbadubdub',
  'supercalifragilisticexpialidocious',
  // A season or a month, with the year and a mark or two.
  'spring123456789',
  'summer123456789',
  'autumn123456789',
  'winter123456789',
  'january12345678',
  'february1234567',
  'march1234567890',
  'april1234567890',
  'may123456789012',
  'june12345678901',
  'july12345678901',
  'august123456789',
  'september123456',
  'october12345678',
  'november1234567',
  'december1234567',
];

const SPACES = /\s+/gu;
const DIGITS_AND_MARKS_AT_ENDS = /^[\p{N}\p{P}\p{S}]+|[\p{N}\p{P}\p{S}]+$/gu;
const MARKS_AT_ENDS = /^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu;

/** A password, a name or a list's entry as the comparison reads it. */
function readAs(text: string): string {
  // Spaces alone are what is typed, and repeat.
  const whole = text.toLowerCase().replace(SPACES, '') || text;
  return (
    whole.replace(DIGITS_AND_MARKS_AT_ENDS, '') ||
    whole.replace(MARKS_AT_ENDS, '') ||
    whole
  );
}

const WELL_KNOWN = new Set(WELL_KNOWN_PASSWORDS.map(readAs));

/** One character, or a group of up to four, at least twice, to the end. */
function isRepeated(chars: readonly string[]): boolean {
  for (let size = 1; size <= 4 && size * 2 <= chars.length; size++) {
    if (chars.every((char, at) => char === chars[at % size])) return true;
  }
  return false;
}

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';
const KEYBOARD = 'qwertyuiopasdfghjklzxcvbnm';

/** Along `order`, one way or the other. */
function isAlong(text: string, order: string): boolean {
  return order.includes(text) || [...order].reverse().join('').includes(text);
}

/**
 * Whole numbers counted up or down by one and written together, at least
 * three, the last perhaps cut short: 123456789101112, 2024202520262027.
 */
function isCountedUp(text: string): boolean {
  if (!/^\d+$/.test(text)) return false;
  for (let size = 1; size * 3 <= text.length; size++) {
    const first = text.slice(0, size);
    if (first.length > 1 && first.startsWith('0')) continue;
    for (const step of [1n, -1n]) {
      let written = '';
      let count = 0;
      for (let n = BigInt(first); written.length < text.length && n >= 0n;) {
        written += n.toString();
        count += 1;
        n += step;
      }
      if (count >= 3 && written.startsWith(text)) return true;
    }
  }
  return false;
}

function isRun(text: string, chars: readonly string[]): boolean {
  return (
    chars.length >= 3 &&
    (isAlong(text, ALPHABET) ||
      isAlong(text, KEYBOARD) ||
      isAlong(text, '0123456789'.repeat(Math.ceil(chars.length / 10) + 1)) ||
      isCountedUp(text))
  );
}

/** A name's full syllables in pinyin, where it holds Chinese. */
function fullPinyin(name: string | null | undefined): string | null {
  return namePinyin(name)?.split(' ')[0] ?? null;
}

/** The part of an email before its @. */
function localPart(email: string): string {
  const at = email.lastIndexOf('@');
  return at < 0 ? email : email.slice(0, at);
}

/**
 * Why a new password is obvious, or null when it is not. The caller
 * refuses it before it is hashed and before the leak lookup is asked.
 */
export function obviousKind(
  password: string,
  known: KnownNames = {},
): ObviousKind | null {
  const left = readAs(password);
  const chars = [...left];

  if (isRepeated(chars)) return 'repeated';
  if (isRun(left, chars)) return 'run';

  const names = [
    known.email ? localPart(known.email) : null,
    known.name,
    fullPinyin(known.name),
    known.organizationName,
    fullPinyin(known.organizationName),
    known.productName,
  ];
  if (names.some((name) => name && readAs(name) === left)) return 'name';

  return WELL_KNOWN.has(left) ? 'well-known' : null;
}

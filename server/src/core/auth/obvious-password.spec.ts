import { obviousKind, WELL_KNOWN_PASSWORDS } from './obvious-password';

/**
 * The obvious list (ADR-096, R2). Each kind is shown by passwords no other
 * kind refuses, so each test fails with its kind taken out. No password is
 * written into a test's name.
 */
describe('obviousKind', () => {
  const ADA = {
    email: 'ada.lovelace@example.com',
    name: 'Ada Lovelace',
    organizationName: 'Northside Tools',
    productName: 'Panivo',
  };

  it('refuses one character, or a group of up to four, repeated to the end', () => {
    for (const password of [
      'aaaaaaaaaaaaaaa',
      'ABABABABABABABAB',
      'abcdabcdabcdabcda',
      '111111111111111',
      '!!!!!!!!!!!!!!!',
      '               ',
      '鱼鱼鱼鱼鱼鱼鱼鱼鱼鱼鱼鱼鱼鱼鱼',
      'Zzzzzzzzzzzzzz2026!',
    ]) {
      expect(obviousKind(password)).toBe('repeated');
    }
  });

  it('refuses a plain run: letters, digits, numbers counted, a keyboard row', () => {
    for (const password of [
      // #725's: the numbers 1 to 12 written together.
      '123456789101112',
      '2024202520262027',
      '121110987654321',
      '1234567890123456',
      '0987654321098765',
      'abcdefghijklmnop',
      'ZYXWVUTSRQPONMLK',
      'qwertyuiopasdfgh',
      'Poiuytrewq123456!',
      'Abc123456789012!',
    ]) {
      expect(obviousKind(password)).toBe('run');
    }
  });

  it('refuses the email before its @, the person’s, the organization’s or the product’s name', () => {
    for (const password of [
      'Ada.Lovelace2026!',
      'ada lovelace 123456',
      'NorthsideTools2026!',
      'Panivo2026!!!!!!!!',
    ]) {
      expect(obviousKind(password, ADA)).toBe('name');
    }
    // Only the names the caller has.
    expect(obviousKind('NorthsideTools2026!', { name: 'Ada' })).toBeNull();
  });

  it('refuses the person’s name in pinyin where it is written in Chinese', () => {
    const known = { name: '王秀兰' };
    // The walkthrough panel's senior: her name, then her birth date.
    for (const password of [
      'wangxiulan19580312',
      'Wang Xiulan 1958!',
      '王秀兰19580312',
    ]) {
      expect(obviousKind(password, known)).toBe('name');
    }
    // The whole password, as for any name; and a name with no Chinese has
    // no pinyin to compare.
    expect(obviousKind('wang xiulan keeps the ledger', known)).toBeNull();
    expect(obviousKind('wangxiulan19580312', { name: 'Wang' })).toBeNull();
  });

  it('refuses the organization’s name in pinyin where it is written in Chinese', () => {
    const known = { organizationName: '北海蜂蜜' };
    for (const password of ['beihaifengmi2026!', 'Beihai Fengmi 888888']) {
      expect(obviousKind(password, known)).toBe('name');
    }
    expect(obviousKind('beihai fengmi sells clover honey', known)).toBeNull();
  });

  it('refuses a well-known password, read as typed with any case, spaces or tail', () => {
    for (const password of [
      'correct horse battery staple',
      'Password123456789!',
      '1qaz2wsx3edc4rfv',
      'September2026!!!',
    ]) {
      expect(obviousKind(password)).toBe('well-known');
    }
  });

  it('compares the whole password, never a word inside it', () => {
    expect(
      obviousKind('northside tools ships vitamin d on fridays', ADA),
    ).toBeNull();
    expect(obviousKind('my password is long and mine', ADA)).toBeNull();
  });

  it('accepts what is not obvious, digits alone among them', () => {
    for (const password of [
      '839201746583920',
      'x83920174658392',
      'horse✔️battery🔋',
      'correct-horse-battery',
      'e2e-password-123',
      'demo-password-2026',
      'volume-password-2026',
    ]) {
      expect(obviousKind(password, ADA)).toBeNull();
    }
  });
});

describe('WELL_KNOWN_PASSWORDS', () => {
  it('holds at most 100, each of 15 characters or more', () => {
    expect(WELL_KNOWN_PASSWORDS.length).toBeLessThanOrEqual(100);
    for (const password of WELL_KNOWN_PASSWORDS) {
      expect([...password].length).toBeGreaterThanOrEqual(15);
    }
  });

  it('holds none that repeats or runs, which are refused already', () => {
    for (const password of WELL_KNOWN_PASSWORDS) {
      expect(obviousKind(password)).toBe('well-known');
    }
  });
});

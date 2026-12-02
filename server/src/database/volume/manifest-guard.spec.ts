import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { keepManifest, refuseManifest } from './manifest-guard';

/** seed:volume's guard over another database's manifest (#731). */
describe('the volume seed’s manifest guard', () => {
  let path: string;

  beforeEach(() => {
    path = join(mkdtempSync(join(tmpdir(), 'manifest-')), 'volume-large.json');
  });

  function write(manifest: object): void {
    writeFileSync(path, JSON.stringify(manifest));
  }

  it('lets the seed go on when there is no manifest', () => {
    expect(refuseManifest(path, 'volume', false)).toBeNull();
  });

  it('lets the seed go on over the same database’s manifest', () => {
    write({ database: 'volume', seededAt: '2026-11-20T10:00:00.000Z' });

    expect(refuseManifest(path, 'volume', false)).toBeNull();
  });

  it('refuses over another database’s manifest, naming it and the option', () => {
    write({ database: 'volume', seededAt: '2026-11-20T10:00:00.000Z' });

    const refusal = refuseManifest(path, 'spare', false);

    expect(refusal).toContain('written for the database volume');
    expect(refusal).toContain('runs on spare');
    expect(refusal).toContain('--replace-manifest');
  });

  it('refuses over a manifest that names no database', () => {
    write({ seededAt: '2026-11-20T10:00:00.000Z' });

    const refusal = refuseManifest(path, 'volume', false);

    expect(refusal).toContain('names no database');
    expect(refusal).toContain('--replace-manifest');
  });

  it('goes on with the option given, and keeps the old manifest beside it', () => {
    write({ database: 'volume', seededAt: '2026-11-20T10:00:00.000Z' });

    expect(refuseManifest(path, 'spare', true)).toBeNull();

    const kept = keepManifest(path);

    expect(kept).toBe(path.replace(/\.json$/, '-2026-11-20.json'));
    expect(existsSync(path)).toBe(false);
    expect(JSON.parse(readFileSync(kept!, 'utf8'))).toMatchObject({
      database: 'volume',
    });
  });

  it('keeps nothing when there is no manifest', () => {
    expect(keepManifest(path)).toBeNull();
  });
});

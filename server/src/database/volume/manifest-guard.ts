import { existsSync, readFileSync, renameSync } from 'node:fs';

/** The option that lets seed:volume replace another database's manifest. */
export const REPLACE_MANIFEST = '--replace-manifest';

/**
 * Why seed:volume must not go on, or null when it may (#731): the manifest
 * at `path` was written for another database, or names none, and
 * `--replace-manifest` was not given. Read at the start, before a row is
 * written, since the seed takes minutes to hours.
 */
export function refuseManifest(
  path: string,
  database: string,
  replace: boolean,
): string | null {
  if (replace || !existsSync(path)) return null;

  const { database: written } = JSON.parse(readFileSync(path, 'utf8')) as {
    database?: string;
  };
  if (written === database) return null;

  const whose =
    written === undefined
      ? 'names no database, so it was written before manifests named theirs'
      : `was written for the database ${written}`;
  return `${path} ${whose}, and this seed runs on ${database}. Seeding would replace it, and perf would read the wrong organizations. Run against the database it names, or add ${REPLACE_MANIFEST} to replace it; the old one is kept beside it.`;
}

/**
 * Moves the manifest at `path` beside it, its `seededAt` day added to its
 * name, before seed:volume replaces it, and returns where it went, or null
 * when there is none: a manifest is the only record of a volume database's
 * accounts, and seeding again takes hours (#731).
 */
export function keepManifest(path: string): string | null {
  if (!existsSync(path)) return null;

  const { seededAt } = JSON.parse(readFileSync(path, 'utf8')) as {
    seededAt: string;
  };
  const kept = path.replace(/\.json$/, `-${seededAt.slice(0, 10)}.json`);
  renameSync(path, kept);
  return kept;
}

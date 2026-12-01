import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

import * as ts from 'typescript';

/**
 * The seeds, and each command in src/cli/ that boots the application, run
 * with the password leak lookup off (ADR-096, R5): each imports
 * config/leak-check-off.ts as its first statement, before AppModule reads
 * its settings, and once. Read from each file's own statements, so a
 * mention in a comment, or an import after AppModule's, does not count.
 */
const SRC = join(__dirname, '..');
const OFF = join(SRC, 'config', 'leak-check-off');
const APP_MODULE = join(SRC, 'app.module');

/** The seeds that set passwords, named; the commands are found below. */
const SEEDS = ['database/seed-demo.ts', 'database/seed-volume.ts'];

/** The modules a file imports, resolved, in the order it imports them. */
function importsOf(module: string): { path: string; first: boolean }[] {
  const file = join(SRC, module);
  const source = ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
  );
  return source.statements.flatMap((statement, index) =>
    ts.isImportDeclaration(statement) &&
    ts.isStringLiteral(statement.moduleSpecifier) &&
    statement.moduleSpecifier.text.startsWith('.')
      ? [
          {
            path: resolve(dirname(file), statement.moduleSpecifier.text),
            first: index === 0 && statement.importClause === undefined,
          },
        ]
      : [],
  );
}

/** Each command in src/cli/ that imports AppModule, so boots the app. */
function commandsBootingTheApp(): string[] {
  return readdirSync(join(SRC, 'cli'), { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.ts') && !name.endsWith('.spec.ts'))
    .map((name) => relative(SRC, join(SRC, 'cli', name)))
    .filter((module) =>
      importsOf(module).some(({ path }) => path === APP_MODULE),
    );
}

describe('the leak lookup off in the seeds and the commands (ADR-096, R5)', () => {
  const scripts = [...SEEDS, ...commandsBootingTheApp()];

  it('finds each seed booting the application', () => {
    for (const seed of SEEDS) {
      expect(
        importsOf(seed).some(({ path }) => path === APP_MODULE),
        seed,
      ).toBe(true);
    }
  });

  it('turns it off once in each, as its first statement', () => {
    const counted = scripts.map((module) => {
      const offs = importsOf(module).filter(({ path }) => path === OFF);
      return [module, offs.length, offs.every(({ first }) => first)];
    });

    expect(counted).toEqual(scripts.map((module) => [module, 1, true]));
  });

  it('never turns it off in the server itself', () => {
    expect(importsOf('main.ts').some(({ path }) => path === OFF)).toBe(false);
  });

  it('sets the setting off when imported', async () => {
    const before = process.env.PASSWORD_LEAK_CHECK;
    process.env.PASSWORD_LEAK_CHECK = 'hibp';
    try {
      // .js, as a dynamic import is written under nodenext.
      await import('./leak-check-off.js');
      expect(process.env.PASSWORD_LEAK_CHECK).toBe('off');
    } finally {
      if (before === undefined) delete process.env.PASSWORD_LEAK_CHECK;
      else process.env.PASSWORD_LEAK_CHECK = before;
    }
  });
});

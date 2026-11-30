import { ESLint, type Linter } from 'eslint';
import { expect } from 'vitest';

/**
 * The lint tests' one setup (review 6): a rule read through
 * eslint.config.js as npm run lint reads it, on a sample that must parse.
 * For a test that runs in Node (`// @vitest-environment node`).
 */
// client/, from this file's own address, so the config is npm run lint's
// wherever Vitest was started. Without types: the samples are in no
// tsconfig, and the rules read only the syntax.
const eslint = new ESLint({
  cwd: decodeURIComponent(new URL('../..', import.meta.url).pathname),
  overrideConfig: {
    languageOptions: { parserOptions: { projectService: false } },
  },
});

/**
 * What `ruleId` says of `code` as a file at `filePath`, `defaultPath`
 * when none is given: its messages, in order.
 */
export function refusalsOf(ruleId: string, defaultPath?: string) {
  return async (code: string, filePath = defaultPath): Promise<string[]> => {
    const [result] = await eslint.lintText(`${code}\n`, { filePath });
    // A sample that does not parse would be left alone, testing nothing.
    expect(result.messages.filter(({ fatal }) => fatal)).toEqual([]);
    return result.messages
      .filter((message) => message.ruleId === ruleId)
      .map((message) => message.message);
  };
}

/**
 * Message `id` of a plugin's rule, `plugin/rule`, as its meta writes it,
 * found through the config: so a reworded message changes in its rule
 * alone.
 */
export async function messageOf(ruleId: string, id: string): Promise<string> {
  const [plugin, name] = ruleId.split('/');
  const config = (await eslint.calculateConfigForFile(
    'src/sample.tsx',
  )) as Linter.Config;
  const rule = config.plugins?.[plugin]?.rules?.[name];
  const message =
    typeof rule === 'object' ? rule.meta?.messages?.[id] : undefined;
  if (!message) throw new Error(`${ruleId} has no message ${id}`);
  return message;
}

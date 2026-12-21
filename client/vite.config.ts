import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import {
  sentryVitePlugin,
  type SentryVitePluginOptions,
} from '@sentry/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

import { API_REVISION } from './src/api/revision.gen.ts';
import { Locale } from './src/api/types.gen.ts';
import { releaseOf } from './src/errors/release.ts';
import { LOADING_FAILED } from './src/lib/loading-words.ts';
import { INDICATOR_DELAY_MS } from './src/lib/use-delayed-flag.ts';
import { DARK, LIGHT, MARK, MARK_SHAPE, RADIUS } from './src/theme/tokens.ts';
import type { Build } from './src/version/build.ts';

/**
 * Recompiles the catalogues while `npm run dev` runs (ADR-054).
 *
 * The browser reads src/i18n/compiled/, which `predev` writes once at start.
 * A catalogue changed afterwards — a translation edited, a branch switched,
 * patches applied with `git am` — used to reach the screen only after a
 * restart, and until then every new message showed its English. Now a
 * change to src/locales/*.json runs the same `i18n:compile`, and Vite
 * reloads the page from the fresh files. A compile that fails, a catalogue
 * mid-edit that is not yet valid JSON, is reported and leaves the last good
 * files in place.
 */
function recompileCatalogues(): Plugin {
  return {
    name: 'recompile-catalogues',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root;
      const locales = path.join(root, 'src/locales');
      const formatjs = path.join(root, 'node_modules/.bin/formatjs');
      const { logger } = server.config;

      let running = false;
      let again = false;

      const compile = () => {
        // One at a time: a save that lands mid-compile runs once more after.
        if (running) {
          again = true;
          return;
        }
        running = true;

        execFile(
          formatjs,
          [
            'compile-folder',
            '--format',
            'simple',
            '--ast',
            'src/locales',
            'src/i18n/compiled',
          ],
          { cwd: root },
          (error, _stdout, stderr) => {
            running = false;
            if (error) {
              // The reason, not the CLI's stack: "Failed to parse JSON in
              // file: src/locales/zh-Hans.json".
              const reason =
                stderr.split('\n').find((line) => line.trim()) ?? error.message;
              logger.error(`Catalogues not recompiled. ${reason}`, {
                timestamp: true,
              });
            } else {
              // With the words a language's failure is said in, which
              // `npm run i18n:compile` writes after it (ADR-081).
              try {
                execFileSync(process.execPath, [
                  path.join(root, 'scripts/write-failure-words.mjs'),
                ]);
                logger.info('Catalogues recompiled.', { timestamp: true });
              } catch {
                logger.error(
                  'Catalogues recompiled, but not the words a failed language is said in.',
                  { timestamp: true },
                );
              }
            }
            if (again) {
              again = false;
              compile();
            }
          },
        );
      };

      server.watcher.add(locales);
      server.watcher.on('all', (_event, file) => {
        if (path.dirname(file) === locales && file.endsWith('.json')) {
          compile();
        }
      });
    },
  };
}

/**
 * The product's name in the browser's tab and bookmarks: VITE_APP_NAME from
 * the repository's .env, read here once at start, so renaming the product
 * (or one deployment of it, for a customer) is a setting, not an edit.
 * Escaped in index.html, since it lands in HTML. vitest.config.ts gives the
 * component tests the default.
 *
 * Beside it, ADR-082's settings, read the same way:
 *
 * - VITE_APP_NAME_<TAG>, the name in one language the app speaks, such as
 *   VITE_APP_NAME_ZH_HANS or VITE_APP_NAME_FR_CA, else VITE_APP_NAME,
 *   handed to the app as __APP_NAMES__. It names the tabs and the marks in
 *   that language; index.html's title and the manifest each hold one name,
 *   VITE_APP_NAME, the home screen's.
 * - VITE_COPYRIGHT_HOLDER, the © line's holder, with the build's year, so
 *   nobody edits it in January, handed to the app as __COPYRIGHT__. Unset,
 *   as on a fork, no © line, rather than someone else's name.
 * - VITE_SITE_URL, the site's own address: a shared link's card needs its
 *   picture's address in full. Unset, the card has no picture.
 */
const DEFAULT_APP_NAME = 'web-app-foundation';

export interface BrandSettings {
  /** The name in each language, English's VITE_APP_NAME, the home screen's. */
  names: Record<Locale, string>;
  /** "© 2026 Zhenzhong (Bob) Zhou", or null with no holder. */
  copyright: string | null;
  /** The address of a shared link's picture, or null with no site. */
  picture: string | null;
}

/** The setting naming the product in a language: fr-CA's VITE_APP_NAME_FR_CA. */
const nameSetting = (locale: Locale) =>
  `VITE_APP_NAME_${locale.toUpperCase().replaceAll('-', '_')}`;

export function brandSettings(
  env: Record<string, string | undefined>,
  year: number,
): BrandSettings {
  const name = env.VITE_APP_NAME || DEFAULT_APP_NAME;
  const holder = env.VITE_COPYRIGHT_HOLDER;

  return {
    // English, the language the catalogues are written in, is
    // VITE_APP_NAME's own.
    names: Object.fromEntries(
      Object.values(Locale).map((locale) => [
        locale,
        (locale !== 'en' && env[nameSetting(locale)]) || name,
      ]),
    ) as Record<Locale, string>,
    copyright: holder ? `© ${year} ${holder}` : null,
    picture: pictureAt(env.VITE_SITE_URL),
  };
}

/** The card's picture on the site; a site that is no address stops the build. */
function pictureAt(site: string | undefined): string | null {
  if (!site) return null;
  const picture = URL.parse('/og-image.png', site);
  if (picture?.protocol !== 'https:' && picture?.protocol !== 'http:') {
    throw new Error(
      `VITE_SITE_URL is ${site}, not the site's address, such as https://web-app-foundation-client.onrender.com.`,
    );
  }
  return picture.href;
}

/** The icons the manifest names, made from docs/brand/ (ADR-082). */
const MANIFEST_ICONS = [
  { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
  { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
  {
    src: '/icon-maskable-512.png',
    sizes: '512x512',
    type: 'image/png',
    purpose: 'maskable',
  },
];

function appName(mode: string): Plugin {
  // loadEnv also takes a NODE_ENV it finds in a file as the build's own,
  // and the root .env has the server's NODE_ENV=development: every local
  // build then shipped React's development bundle, 250 kB more than CI's.
  // Only the brand's settings are wanted from it.
  const userNodeEnv = process.env.VITE_USER_NODE_ENV;
  const settings = brandSettings(
    loadEnv(mode, '..', [
      'VITE_APP_NAME',
      'VITE_COPYRIGHT_HOLDER',
      'VITE_SITE_URL',
    ]),
    new Date().getFullYear(),
  );
  if (userNodeEnv === undefined) delete process.env.VITE_USER_NODE_ENV;
  // English's, VITE_APP_NAME, the one name index.html and the manifest hold.
  const name = settings.names.en;
  const escaped = name
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

  /**
   * The home screen's name and icons (ADR-082). It is there for those, so
   * `browser`: added to a home screen, the app still opens with the
   * browser's bar and its back button. Written here, as version.json is,
   * since it holds the name; the dev server answers it too, for a spec run
   * on it (E2E_DEV_SERVER, playwright.config.ts) and the screenshots.
   */
  const manifest = JSON.stringify({
    name,
    short_name: name,
    icons: MANIFEST_ICONS,
    start_url: '/',
    display: 'browser',
  });

  return {
    name: 'app-name',
    config: () => ({
      define: {
        __APP_NAMES__: JSON.stringify(settings.names),
        __COPYRIGHT__: JSON.stringify(settings.copyright),
      },
    }),
    transformIndexHtml: (html) => ({
      html: html.replaceAll('%APP_NAME%', escaped),
      tags: settings.picture
        ? [
            {
              tag: 'meta',
              attrs: { property: 'og:image', content: settings.picture },
              injectTo: 'head',
            },
          ]
        : [],
    }),
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.split('?')[0] !== '/manifest.webmanifest') {
          return next();
        }
        response.setHeader('Content-Type', 'application/manifest+json');
        response.end(manifest);
      });
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.webmanifest',
        source: manifest,
      });
    },
  };
}

/**
 * src/loading.js, the loading mark's script (ADR-082), in /assets/ under a
 * name from its content, which Render has a browser keep for a year
 * (render.md), so a page load waits for it once per change of it rather
 * than asking again every time. Vite bundles only modules, and this is a
 * classic script so that it runs before the page draws, so it is written
 * here, its tag added at the end of <head>, after the theme-color tags it
 * reads. The dev server answers it, read afresh on each request.
 */
function loadingScript(): Plugin {
  const file = new URL('./src/loading.js', import.meta.url);
  // With the words it shows if the app's files do not load, in each
  // language, from the catalogues: none is loaded by then.
  const source = () =>
    readFileSync(file, 'utf8').replace(
      "'%LOADING_FAILED%'",
      JSON.stringify(loadingFailedWords()),
    );
  const hash = createHash('sha256').update(source()).digest('hex');
  const fileName = `assets/loading-${hash.slice(0, 8)}.js`;

  return {
    name: 'loading-script',
    transformIndexHtml: () => [
      { tag: 'script', attrs: { src: `/${fileName}` }, injectTo: 'head' },
    ],
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.split('?')[0] !== `/${fileName}`) return next();
        response.setHeader('Content-Type', 'text/javascript');
        response.end(source());
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName, source: source() });
    },
  };
}

/** LOADING_FAILED in each language, as the catalogues give it. */
function loadingFailedWords(): Record<
  Locale,
  { line: string; reload: string }
> {
  return Object.fromEntries(
    Object.values(Locale).map((locale) => {
      const catalogue = JSON.parse(
        readFileSync(
          new URL(`./src/locales/${locale}.json`, import.meta.url),
          'utf8',
        ),
      ) as Record<string, string>;
      return [
        locale,
        {
          line: catalogue[LOADING_FAILED.line.id],
          reload: catalogue[LOADING_FAILED.reload.id],
        },
      ];
    }),
  ) as Record<Locale, { line: string; reload: string }>;
}

/** How long the loading mark waits to appear, so a quick load shows none. */
const MARK_DELAY_MS = 300;

/**
 * tokens.ts in index.html (ADR-055, ADR-082): the page's colours, for the
 * browser's bar (theme-color) and the page under the loading mark; and the
 * loading mark's shape and colours, MARK_SHAPE and MARK, as ProductMark
 * draws them, so neither can drift from what the app draws. Its bar waits
 * the app's own delay for an indicator after the mark.
 */
const TOKENS: Record<string, string> = {
  PAGE_LIGHT: LIGHT.page,
  PAGE_DARK: DARK.page,
  TEXT_LIGHT: LIGHT.text,
  TEXT_DARK: DARK.text,
  RADIUS_CONTROL: `${RADIUS.control}px`,
  MARK_BOWL: MARK.light.bowl,
  MARK_STEM: MARK.light.stem,
  MARK_ON_DARK_BOWL: MARK.onDark.bowl,
  MARK_ON_DARK_STEM: MARK.onDark.stem,
  MARK_TRANSFORM: MARK_SHAPE.transform,
  MARK_BOWL_PATH: MARK_SHAPE.bowl,
  MARK_STEM_PATH: MARK_SHAPE.stem,
  MARK_DELAY: `${MARK_DELAY_MS}ms`,
  BAR_DELAY: `${MARK_DELAY_MS + INDICATOR_DELAY_MS}ms`,
};

/** index.html with those values in place of their placeholders; others stay. */
export function withTokens(html: string): string {
  return html.replaceAll(
    /%([A-Z_]+)%/g,
    (found, key: string) => TOKENS[key] ?? found,
  );
}

function fromTokens(): Plugin {
  return { name: 'from-tokens', transformIndexHtml: withTokens };
}

/**
 * The build's name, compiled into the app and written beside it as
 * version.json (ADR-081), so a tab left open across a deploy can tell that
 * the files on the server are no longer its own.
 *
 * The build is the commit Render builds (RENDER_GIT_COMMIT), else git's,
 * else the time, for a build made outside a checkout. version.json adds the
 * release, as package.json names it, and the API revision the build was
 * made for: a newer build with a higher revision means an API that refuses
 * this tab's saves. The hashed files come and go with each build; this one
 * keeps its name, so a tab can ask for it.
 *
 * The dev server answers /version.json itself, naming the build `dev`,
 * which the check never counts as newer.
 */
function thisBuild(command: 'build' | 'serve'): Build {
  const builtAt = new Date().toISOString();
  const build =
    command === 'serve'
      ? 'dev'
      : process.env.RENDER_GIT_COMMIT || gitCommit() || builtAt;
  const { version } = JSON.parse(
    readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
  ) as { version: string };
  return { build, builtAt, version };
}

/** The build compiled into the app as __BUILD__, and written as version.json. */
function versionFile({ build, builtAt, version }: Build): Plugin {
  const file = JSON.stringify({
    build,
    builtAt,
    version,
    apiRevision: API_REVISION,
  });

  return {
    name: 'version-file',
    config: () => ({
      define: { __BUILD__: JSON.stringify({ build, builtAt, version }) },
    }),
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.split('?')[0] !== '/version.json') return next();
        response.setHeader('Content-Type', 'application/json');
        response.setHeader('Cache-Control', 'no-store');
        response.end(file);
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: file });
    },
  };
}

/**
 * The pseudo-language, en-XA, is for development and the browser tests
 * (ADR-054's November 2026 amendment, R9): a production build neither has
 * it nor offers it. Its code sits behind `__DEV_AND_TESTS__`, compiled in
 * below: true on the dev server and in the browser suite's build, which
 * loads it (ADR-054's amendment for #530), false in every other build, so
 * the picker's line for it goes and src/i18n/pseudo.ts with it. Named
 * here, not read from src/lib/locales.ts, which reads that setting as it
 * loads.
 */
const PSEUDO_TAG = 'en-XA';
const PSEUDO_MODULE = 'src/i18n/pseudo.ts';

/** A built chunk, as much of it as the check reads. */
interface BuiltChunk {
  fileName: string;
  code: string;
  modules: Record<string, { renderedLength: number }>;
}

/**
 * Where a build's chunks carry what is for development and the browser
 * tests alone, each a line: a chunk that names `name`, or holds the code of
 * `module`.
 */
function carrying(
  chunks: BuiltChunk[],
  name: string,
  module: string,
): string[] {
  return chunks.flatMap(({ fileName, code, modules }) => [
    ...(code.includes(name) ? [`${fileName} names ${name}`] : []),
    ...Object.entries(modules)
      .filter(
        ([id, { renderedLength }]) => renderedLength > 0 && id.endsWith(module),
      )
      .map(() => `${fileName} holds ${module}`),
  ]);
}

/** What of the pseudo-language a build's chunks carry, each a line. */
export const pseudoLanguageIn = (chunks: BuiltChunk[]): string[] =>
  carrying(chunks, PSEUDO_TAG, PSEUDO_MODULE);

/**
 * The page that throws as it draws, on purpose, where the browser suite
 * reaches the crash page before sign-in (ADR-008's amendment for #530):
 * behind `__DEV_AND_TESTS__`, en-XA's own setting, compiled in below, so
 * every build but the suite's drops the page and its address, and a
 * visitor there meets Page not found. Named here, not read from App.tsx.
 */
const THROWS_ON_PURPOSE_PATH = '/throws-on-purpose';
const THROWS_ON_PURPOSE_MODULE = 'src/errors/throws-on-purpose-page.tsx';

/** What of the page that throws on purpose a build's chunks carry, each a line. */
export const throwsOnPurposeIn = (chunks: BuiltChunk[]): string[] =>
  carrying(chunks, THROWS_ON_PURPOSE_PATH, THROWS_ON_PURPOSE_MODULE);

/** What is for development and the browser tests alone, and its finder. */
const DEV_AND_TESTS_ONLY = [
  { what: 'the pseudo-language', find: pseudoLanguageIn },
  { what: 'the page that throws on purpose', find: throwsOnPurposeIn },
];

/**
 * Stops a build whose chunks carry what is for development and the browser
 * tests alone, en-XA or the page that throws on purpose, naming each and
 * where: every build but the browser suite's, which has them on purpose.
 */
function withoutDevAndTests(): Plugin {
  return {
    name: 'without-dev-and-tests',
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle).filter(
        (output) => output.type === 'chunk',
      );
      const found = DEV_AND_TESTS_ONLY.flatMap(({ what, find }) => {
        const where = find(chunks);
        return where.length > 0
          ? [
              `The build carries ${what}, which is for development and the browser tests only: ${where.join('; ')}.`,
            ]
          : [];
      });
      if (found.length > 0) {
        this.error(`${found.join(' ')} Keep it behind __DEV_AND_TESTS__.`);
      }
    },
  };
}

/**
 * React's development code, a module of react's, react-dom's or
 * scheduler's own `cjs/*.development.js`, which a build takes in place of
 * the production code when NODE_ENV is development in the shell or the
 * host that runs it (#722): larger and slower, and nothing failed.
 */
const REACT_DEVELOPMENT_MODULE =
  /\/node_modules\/(?:react|react-dom|scheduler)\/cjs\/([^/]+\.development\.js)$/;

/** Where a build's chunks hold React's development code, each a line. */
export const reactDevelopmentIn = (chunks: BuiltChunk[]): string[] =>
  chunks.flatMap(({ fileName, modules }) =>
    Object.entries(modules).flatMap(([id, { renderedLength }]) => {
      const found = renderedLength > 0 && REACT_DEVELOPMENT_MODULE.exec(id);
      return found ? [`${fileName} holds ${found[1]}`] : [];
    }),
  );

/**
 * Stops every build, the browser suite's included, whose chunks hold
 * React's development code, naming where.
 */
function withReactProduction(): Plugin {
  return {
    name: 'with-react-production',
    generateBundle(_options, bundle) {
      const where = reactDevelopmentIn(
        Object.values(bundle).filter((output) => output.type === 'chunk'),
      );
      if (where.length > 0) {
        this.error(
          `The build carries React's development code: ${where.join('; ')}. Build with NODE_ENV unset or production.`,
        );
      }
    },
  };
}

/** The commit checked out, or nothing outside a git checkout. */
function gitCommit(): string | undefined {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return undefined;
  }
}

/**
 * Readable browser traces (ADR-084). With SENTRY_AUTH_TOKEN set, as on
 * Render's static site, the build writes hidden source maps (files that map
 * the minified code back to the source, named by no published file), and
 * Sentry's plugin uploads them to SENTRY_ORG's SENTRY_PROJECT under the
 * release the error tracker names, `<version>+<commit>`, then deletes them,
 * so the site serves none. Without the token, no maps and no plugin: the
 * build is as it was.
 *
 * An upload that fails is logged and the build goes on; the maps are
 * deleted either way. The settings are the process's own, never the
 * repository's .env, so a build on a developer's machine uploads nothing.
 */
export function sourceMapUpload(
  env: Record<string, string | undefined>,
  build: Build,
): SentryVitePluginOptions | null {
  if (!env.SENTRY_AUTH_TOKEN) return null;
  return {
    authToken: env.SENTRY_AUTH_TOKEN,
    org: env.SENTRY_ORG,
    project: env.SENTRY_PROJECT,
    release: {
      // The reports' own, which tracker.ts sets on each, so nothing is
      // injected; and no commits read from git for Sentry.
      name: releaseOf(build),
      inject: false,
      setCommits: false,
    },
    sourcemaps: {
      filesToDeleteAfterUpload: path.join(import.meta.dirname, 'dist/**/*.map'),
    },
    errorHandler: (error) => {
      console.warn(`Source maps not uploaded to Sentry. ${error.message}`);
    },
    // Nothing about this build sent to Sentry's own project.
    telemetry: false,
  };
}

/**
 * The browser suite's own build (ADR-008's amendment for #530), `npm run
 * build:e2e`, which playwright.config.ts runs and then serves with
 * `npm run preview:e2e`. It is the production build, React's production
 * code and the parser's stub among it, with NODE_ENV unset or production
 * (playwright.config.ts sets it), but for what the tests need: a
 * folder of its own, so a browser run leaves dist/, the files that ship,
 * as it was; source maps, served, so a trace can name the source; and the
 * build's manifest, .vite/manifest.json, which file each source became, so
 * a test can find a page's chunk from disk. Nothing from it is uploaded to
 * the error tracker.
 */
const E2E_MODE = 'e2e';
const E2E_BUILD = {
  outDir: 'dist-e2e',
  sourcemap: true,
  manifest: true,
} as const;

export default defineConfig(({ command, mode }) => {
  const build = thisBuild(command);
  const forTests = mode === E2E_MODE;
  // en-XA, and the page that throws on purpose: on the dev server and in
  // the browser suite's build alone (src/dev-and-tests.d.ts).
  const devAndTests = command === 'serve' || forTests;
  const upload =
    command === 'build' && !forTests
      ? sourceMapUpload(process.env, build)
      : null;
  // The CLI the plugin uploads with sends Sentry its own usage reports,
  // naming the organization and the project, unless its setting says not to.
  if (upload) process.env.SENTRY_CLI_NO_TELEMETRY = '1';

  return {
    plugins: [
      react(),
      recompileCatalogues(),
      appName(mode),
      fromTokens(),
      loadingScript(),
      versionFile(build),
      !devAndTests && withoutDevAndTests(),
      command === 'build' && withReactProduction(),
      upload && sentryVitePlugin(upload),
    ],
    define: {
      __DEV_AND_TESTS__: JSON.stringify(devAndTests),
    },
    resolve: {
      /**
       * In a production build, the ICU parser is swapped for its stub (ADR-054).
       * Every catalogue reaches the browser already parsed (npm run
       * i18n:compile), so the parser would be weight with nothing to do. The
       * dev server keeps it, so a message added in code and not yet
       * extracted still renders from its English while someone works on it;
       * the browser suite's build has the stub, as what ships does.
       */
      alias:
        command === 'build'
          ? [
              {
                find: /^@formatjs\/icu-messageformat-parser$/,
                replacement: '@formatjs/icu-messageformat-parser/no-parser.js',
              },
            ]
          : [],
    },
    // Raised from Vite's 500KB default. MUI is most of the bundle, and ADR-021
    // accepts that: this surface sits behind a login wall, where first paint is
    // not a conversion metric. Route-level code splitting waits for its
    // trigger, a first load reported slow on a phone or on the free instance,
    // or the first real customer (docs/handoff.md, After the handover).
    build: {
      chunkSizeWarningLimit: 700,
      sourcemap: upload ? 'hidden' : false,
      ...(forTests ? E2E_BUILD : {}),
    },
    server: {
      port: 5173,
      // Fail rather than drift to 5174: CLIENT_URL is baked into every
      // verification and reset link (ADR-017), and a silently moved port turns
      // those into dead links with nothing in the logs.
      strictPort: true,
      // Off for the browser suite's dev server, under E2E_DEV_SERVER, and
      // the screenshots', which their Playwright configs start with
      // VITE_HMR=off (#183): a file saved during a run reloaded a page in
      // the middle of a form. `npm run dev` keeps hot reload.
      hmr: process.env.VITE_HMR !== 'off',
      // The preview server, which serves the browser suite's build, takes
      // this proxy too: Vite's preview.proxy is server.proxy unless set.
      proxy: {
        '/api': {
          // Playwright sets this so the e2e stack runs on its own ports and
          // cannot be confused with the dev one.
          target: process.env.VITE_API_TARGET ?? 'http://localhost:3000',
          changeOrigin: true,
          // Nest has no global prefix — it serves /v1/... (ADR-013). /api is a
          // browser-side convention only, stripped before forwarding. Without
          // this every request 404s at /api/v1/... and the failure looks like a
          // missing route rather than a proxy misconfiguration.
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
  };
});

import { makeDsn } from '@sentry/core';
import { z } from 'zod';

import { CALENDAR_DAY_INPUTS } from '../common/dto/calendar-day';
import { REGISTRATION_MODES } from '../common/registration';

/**
 * The single source of truth for environment configuration.
 *
 * Every variable the app reads must appear here. If it isn't in this schema,
 * it doesn't exist as far as the app is concerned — that is the point.
 */
export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  APP_URL: z.url(),
  CLIENT_URL: z.url(),

  DATABASE_URL: z.url(),
  // Optional: absent in every environment except a test run. The pool factory
  // is what actually requires it, and only when NODE_ENV=test.
  DATABASE_URL_TEST: z.url().optional(),

  // Absolute cap: a stolen token cannot be kept alive indefinitely by use.
  SESSION_MAX_AGE_MS: z.coerce.number().int().positive().default(2_592_000_000), // 30d
  // Idle timeout: an abandoned session dies even within the absolute window.
  SESSION_IDLE_MS: z.coerce.number().int().positive().default(604_800_000), // 7d
  // 24h: a verification link sits in an inbox and may not be clicked today.
  VERIFICATION_TOKEN_TTL_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(86_400_000),
  // 1h: a reset token is a live credential for taking over the account, so it
  // gets the shortest life that still tolerates a slow inbox.
  PASSWORD_RESET_TOKEN_TTL_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(3_600_000),

  MAIL_HOST: z.string().default('localhost'),
  MAIL_PORT: z.coerce.number().int().positive().default(1025),
  // NOT z.coerce.boolean(): Boolean('false') === true, which silently
  // enables TLS when the env file explicitly disables it.
  MAIL_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  MAIL_FROM: z.string().min(1),
  // Present in production, absent locally. Its presence selects the HTTP
  // transport — see MailService.
  RESEND_API_KEY: z.string().optional(),

  // ADR-052: whether a calendar day may also arrive as an instant at exactly
  // UTC midnight, the shape clients sent before it. Strict unless a
  // deployment opts in for a transition or an integration that sends
  // instants. Read per request by IsCalendarDay(); declared here so a typo
  // fails at boot rather than silently meaning strict.
  CALENDAR_DAY_INPUT: z.enum(CALENDAR_DAY_INPUTS).default('strict'),

  // ADR-078: who may create an organization themselves, open or by
  // invitation. Read per request by registrationMode(), which also decides
  // what unset means (invitation in production, open elsewhere); declared
  // here so a typo fails at boot rather than silently meaning the default.
  REGISTRATION: z.enum(REGISTRATION_MODES).optional(),
  // ADR-078: the address told of each organization invitation accepted.
  // Optional; empty counts as unset, so `OPERATOR_EMAIL=` in a file tells
  // nobody rather than failing boot. Read per request by operatorEmail().
  OPERATOR_EMAIL: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.email().optional(),
  ),

  // ADR-011, amended for #316: the header a proxy in front sets to the
  // client's own address, cf-connecting-ip on Render. Empty counts as
  // unset, which means req.ip. Read per request by clientAddress();
  // declared here so a name that cannot be a header's fails at boot.
  CLIENT_IP_HEADER: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .string()
      .regex(/^[A-Za-z0-9-]+$/, 'a header name, such as cf-connecting-ip')
      .toLowerCase()
      .optional(),
  ),

  // ADR-084: the error tracker's project address. Unset, nothing starts
  // and nothing leaves, as on a developer's machine and in CI; empty counts
  // as unset. Read by the SDK's own parser, so one it cannot read fails at
  // boot rather than a tracker said to be on that reaches nothing. The
  // deployment's name in the tracker, NODE_ENV when unset.
  ERROR_TRACKER_DSN: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .string()
      .refine(
        trackerCanRead,
        "the project's address as the tracker gives it: https://<key>@<host>/<project number>",
      )
      .optional(),
  ),
  ERROR_TRACKER_ENVIRONMENT: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().optional(),
  ),

  // ADR-096: whether a new password is looked up in Have I Been Pwned's
  // Pwned Passwords, hibp, or not, off: hibp when unset, so production is
  // protected without a step. Off, the obvious list still applies. The
  // tests, the seeds and the browser tests' API run with it off.
  PASSWORD_LEAK_CHECK: z.enum(['hibp', 'off']).default('hibp'),

  RATE_LIMIT_TTL_SECONDS: z.coerce.number().int().positive().default(60),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),

  // Files (ADR-059). `local` keeps them on disk, for development, tests and
  // CI; `s3` in a bucket, which needs the five FILES_S3_* and FILES_BUCKET.
  FILE_STORAGE: z.enum(['local', 's3']).default('local'),
  FILES_LOCAL_DIR: z.string().min(1).default('storage'),
  // The account's address alone. The bucket is FILES_BUCKET, and the client
  // adds it to the path itself, so an address that already ends in the
  // bucket stores every file one folder down, under the bucket's own name,
  // where the nightly copy and the restore drill do not look.
  FILES_S3_ENDPOINT: z
    .url()
    .refine(
      (value) => new URL(value).pathname === '/',
      'the account address only, with nothing after the host; the bucket goes in FILES_BUCKET',
    )
    .optional(),
  FILES_S3_REGION: z.string().min(1).default('auto'),
  FILES_BUCKET: z.string().min(1).optional(),
  FILES_S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  FILES_S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  // Every file and every size an organization keeps, together: 1 GB.
  FILES_ORG_LIMIT_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(1_073_741_824),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Passed to ConfigModule.forRoot({ validate }). Throwing here aborts boot,
 * which is the whole point: a missing DATABASE_URL should fail at startup, not
 * at the first request in production.
 */
export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }

  // A bucket without its address or keys would fail at the first upload,
  // in production; here it fails at boot.
  if (parsed.data.FILE_STORAGE === 's3') {
    const missing = S3_SETTINGS.filter((name) => !parsed.data[name]);
    if (missing.length > 0) {
      throw new Error(
        `Invalid environment configuration:\n${missing
          .map((name) => `  - ${name}: required when FILE_STORAGE is s3`)
          .join('\n')}`,
      );
    }
  }

  return parsed.data;
}

/**
 * Whether the error tracker's SDK can read an address (ADR-084). Its parser
 * prints one it cannot, whole, with console.error, and the value may be
 * another secret pasted into the wrong setting: silenced here, so the
 * refusal names ERROR_TRACKER_DSN and never prints its value.
 */
function trackerCanRead(value: string): boolean {
  const print = console.error;
  console.error = () => undefined;
  try {
    return makeDsn(value) !== undefined;
  } finally {
    console.error = print;
  }
}

const S3_SETTINGS = [
  'FILES_S3_ENDPOINT',
  'FILES_BUCKET',
  'FILES_S3_ACCESS_KEY_ID',
  'FILES_S3_SECRET_ACCESS_KEY',
] as const;

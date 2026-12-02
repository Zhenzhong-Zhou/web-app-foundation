import { createHash, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

/** The server's folder: its seed, its OpenAPI document and its install. */
export const SERVER = fileURLToPath(
  new URL('../../../server/', import.meta.url),
);

interface Connection {
  connect(): Promise<unknown>;
  query<Row>(text: string, values?: unknown[]): Promise<{ rows: Row[] }>;
  end(): Promise<void>;
}

/**
 * The server's own Postgres driver, from its install, which the suite's
 * webServer starts the API from anyway: the client has no driver of its
 * own. The global setup's permission keys use it, the setups that confirm
 * an owner's address (mail.ts), asOrganizationFromBefore and
 * organizationInvitationInDatabase.
 */
const { Client } = createRequire(`${SERVER}package.json`)('pg') as {
  Client: new (config: { connectionString: string }) => Connection;
};

/** Runs `work` on a connection of its own to `url`, closed after. */
export async function onDatabase<T>(
  url: string,
  work: (connection: Connection) => Promise<T>,
): Promise<T> {
  const connection = new Client({ connectionString: url });
  await connection.connect();
  try {
    return await work(connection);
  } finally {
    await connection.end();
  }
}

/**
 * An invitation to set up a new organization (ADR-078), which no route
 * makes, written in the e2e database as `npm run org:invite` writes it:
 * the invitation, and its link's token, kept as its SHA-256 as the
 * server's `hashToken` keeps it. Returns the token the link carries.
 */
export async function organizationInvitationInDatabase(
  email: string,
  organizationName: string,
): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  // The config stops the run when DATABASE_URL_E2E is missing.
  await onDatabase(process.env.DATABASE_URL_E2E as string, async (db) => {
    const { rows } = await db.query<{ id: string }>(
      `insert into organization_invitations
         (email, organization_name, locale, expires_at)
       values (lower($1), $2, 'en', now() + interval '7 days')
       returning id`,
      [email, organizationName],
    );
    await db.query(
      `insert into auth_tokens
         (token_hash, organization_invitation_id, purpose, expires_at)
       values ($1, $2, 'organization_invitation', now() + interval '7 days')`,
      [createHash('sha256').update(token).digest('hex'), rows[0].id],
    );
  });
  return token;
}

/**
 * Makes an organization one from before (ADR-054, amended for #531): its
 * items named in no language yet. A new one always has a language, and no
 * route sets it back, so a test needing such an organization writes it
 * in the e2e database.
 */
export async function asOrganizationFromBefore(
  organizationId: string,
): Promise<void> {
  // The config stops the run when DATABASE_URL_E2E is missing.
  const { rows } = await onDatabase(
    process.env.DATABASE_URL_E2E as string,
    (connection) =>
      connection.query(
        `update organizations set product_name_language = null
         where id = $1 returning id`,
        [organizationId],
      ),
  );
  if (rows.length !== 1) {
    throw new Error(`No organization ${organizationId} to set back`);
  }
}

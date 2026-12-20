// Direct access to the throwaway e2e database, for arranging state the app
// cannot reach on its own (a revoked or expired session, a failing write) and
// for checking what was stored. It never signs anyone in or skips a check the
// app makes. e2e/run.ts only ever points it at a disposable local database.
import { randomUUID } from 'node:crypto'
import postgres from 'postgres'

let client: postgres.Sql | undefined

export function database() {
  const url = process.env.E2E_DATABASE_URL
  if (!url) throw new Error('Run bun run test:e2e to provision a database')
  const parsed = new URL(url)
  if (!['localhost', '127.0.0.1'].includes(parsed.hostname))
    throw new Error('E2E_DATABASE_URL must be a local disposable database.')
  // The same prefix e2e/run.ts requires for a reused database.
  if (!parsed.pathname.slice(1).startsWith('suggestions_e2e'))
    throw new Error('Use a disposable e2e database for this app.')
  client ??= postgres(url, { max: 1, connect_timeout: 2, onnotice: () => {} })
  return client
}

export async function closeDatabase() {
  await client?.end()
  client = undefined
}

type StoredSuggestion = {
  id: number
  description: string
  status: string
  author_name: string | null
  author_email: string | null
}

export async function suggestionsTitled(title: string) {
  return database()<StoredSuggestion[]>`
    SELECT id, description, status, author_name, author_email
    FROM suggestions WHERE title = ${title}`
}

export async function deleteSuggestion(id: number) {
  await database()`DELETE FROM suggestions WHERE id = ${id}`
}

export async function setEmailVerified(email: string, verified: boolean) {
  await database()`UPDATE auth_user SET email_verified = ${verified}
    WHERE email = ${email}`
}

export async function expireSessions(email: string) {
  await database()`UPDATE auth_session SET expires_at = now() - interval '1 minute'
    WHERE user_id = (SELECT id FROM auth_user WHERE email = ${email})`
}

// Makes the database refuse inserts of one title, or updates of one id, until
// the returned function is called, so the real server fails a real request
// for that row only and every other test is unaffected.
export async function failWrites(
  target: { insertTitle: string } | { updateId: number }
) {
  let operation: string
  let condition: string
  if ('insertTitle' in target) {
    operation = 'INSERT'
    if (target.insertTitle.includes('$e2e_trigger$'))
      throw new Error('Title clashes with the trigger quoting')
    condition = `NEW.title = '${target.insertTitle.replaceAll("'", "''")}'`
  } else {
    if (!Number.isInteger(target.updateId)) throw new Error('Bad suggestion id')
    operation = 'UPDATE'
    condition = `NEW.id = ${target.updateId}`
  }
  const name = `e2e_fail_${operation.toLowerCase()}_${randomUUID().replaceAll('-', '')}`
  const sql = database()
  await sql.unsafe(`
    CREATE FUNCTION ${name}() RETURNS trigger LANGUAGE plpgsql AS $e2e_trigger$
    BEGIN
      IF ${condition} THEN
        RAISE EXCEPTION 'e2e: simulated write failure';
      END IF;
      RETURN NEW;
    END $e2e_trigger$;
    CREATE TRIGGER ${name} BEFORE ${operation} ON suggestions
      FOR EACH ROW EXECUTE FUNCTION ${name}();`)
  return async () => {
    await sql.unsafe(`DROP TRIGGER IF EXISTS ${name} ON suggestions;
      DROP FUNCTION IF EXISTS ${name}();`)
  }
}

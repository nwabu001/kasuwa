/**
 * Applies migrations/*.sql to an in-process Postgres (PGlite) with a stand-in for
 * the platform's auth schema, then checks the row level security policies the
 * way the Data API would: as the `authenticated` role with a user id set.
 */
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'

const MIGRATIONS = join(__dirname, '..', 'migrations')
let db: PGlite

const AUTH_STUB = `
  create schema auth;
  create table auth."user" (id text primary key);
  create function auth.uid() returns text language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '') $$;
  create role authenticated nologin;
  create role anon nologin;
  grant usage on schema auth to authenticated, anon;
  grant usage on schema public to authenticated, anon;
  insert into auth."user" (id) values ('user_a'), ('user_b');
`

async function as<T>(user: string, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set request.jwt.claim.sub = '${user}'; set role authenticated;`)
  try {
    return await fn()
  } finally {
    await db.exec(`reset role; reset request.jwt.claim.sub;`)
  }
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(AUTH_STUB)
  const files = readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith('.sql'))
    .sort()
  expect(files.length).toBeGreaterThan(0)
  for (const f of files) {
    expect(f).toMatch(/^\d{14}_[a-z0-9_]+\.sql$/)
    await db.exec(readFileSync(join(MIGRATIONS, f), 'utf8'))
  }
}, 60_000)

const C1 = '11111111-1111-4111-8111-111111111111'
const E1 = '22222222-2222-4222-8222-222222222222'

describe('migrations', () => {
  it('lets a trader write and read their own customers and entries', async () => {
    await as('user_a', async () => {
      await db.query(`insert into public.customers (id, name, phone) values ($1, 'Mama Ngozi', '08031234567')`, [C1])
      await db.query(`insert into public.entries (id, customer_id, kind, amount_minor, description) values ($1, $2, 'credit', 4500000, '3 bags rice')`, [
        E1,
        C1,
      ])
      await db.query(`insert into public.entries (customer_id, kind, amount_minor) values ($1, 'payment', 1000000)`, [C1])
      const rows = await db.query<{ owner_id: string }>(`select owner_id from public.customers`)
      expect(rows.rows).toEqual([{ owner_id: 'user_a' }])
      const bal = await db.query<{ balance_minor: number | string }>(`select balance_minor from public.customer_balances where customer_id = $1`, [C1])
      expect(Number(bal.rows[0].balance_minor)).toBe(3500000)
    })
  })

  it('hides one trader’s book from another', async () => {
    await as('user_b', async () => {
      expect((await db.query(`select * from public.customers`)).rows).toHaveLength(0)
      expect((await db.query(`select * from public.entries`)).rows).toHaveLength(0)
      expect((await db.query(`select * from public.customer_balances`)).rows).toHaveLength(0)
      const upd = await db.query(`update public.customers set name = 'x' where id = $1`, [C1])
      expect(upd.affectedRows ?? 0).toBe(0)
    })
  })

  it('refuses an entry that points at someone else’s customer', async () => {
    await as('user_b', async () => {
      await expect(db.query(`insert into public.entries (customer_id, kind, amount_minor) values ($1, 'credit', 100)`, [C1])).rejects.toThrow(
        /row-level security/,
      )
    })
  })

  it('refuses rows with a forged owner', async () => {
    await as('user_b', async () => {
      await expect(db.query(`insert into public.customers (name, owner_id) values ('Fake', 'user_a')`)).rejects.toThrow(/row-level security/)
    })
  })

  it('keeps the newer edit when an older one arrives late (last write wins)', async () => {
    await as('user_a', async () => {
      await db.query(`update public.customers set name = 'Mama Ngozi (Oil)', updated_at = '2030-01-02T00:00:00Z' where id = $1`, [C1])
      await db.query(`update public.customers set name = 'Old name', updated_at = '2030-01-01T00:00:00Z' where id = $1`, [C1])
      const r = await db.query<{ name: string }>(`select name from public.customers where id = $1`, [C1])
      expect(r.rows[0].name).toBe('Mama Ngozi (Oil)')
    })
  })

  it('rejects invalid amounts and kinds', async () => {
    await as('user_a', async () => {
      await expect(db.query(`insert into public.entries (customer_id, kind, amount_minor) values ($1, 'credit', 0)`, [C1])).rejects.toThrow()
      await expect(db.query(`insert into public.entries (customer_id, kind, amount_minor) values ($1, 'gift', 100)`, [C1])).rejects.toThrow()
    })
  })

  it('gives the anon role nothing', async () => {
    await db.exec(`set role anon;`)
    try {
      await expect(db.query(`select * from public.customers`)).rejects.toThrow(/permission denied/)
    } finally {
      await db.exec(`reset role;`)
    }
  })
})

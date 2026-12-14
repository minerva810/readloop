import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
const alice = '11111111-1111-4111-8111-111111111111',
  bob = '22222222-2222-4222-8222-222222222222';
test('database enforces ownership, atomic progress, analysis locking, stale-result rejection and erasure', async () => {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth,public to anon,authenticated,service_role;
    insert into auth.users values('${alice}'),('${bob}');`);
  await db.exec(readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8'));
  const rpc = async (user: string, action: string, p: unknown = {}) =>
    (
      await db.query<{ result: any }>('select public.readloop_mutate($1,$2,$3::jsonb) as result', [
        user,
        action,
        JSON.stringify(p),
      ])
    ).rows[0].result;
  const book = {
    isbn: '9780000000001',
    title: 'Test book',
    author: 'Author',
    genre: '소설',
    pages: 100,
    publisher: 'Test',
    published: '2026',
    description: '',
    thumbnail: '',
  };
  const a = await rpc(alice, 'add-book', { book });
  const b = await rpc(bob, 'add-book', { book });
  assert.notEqual(a.id, b.id);
  assert.equal((await rpc(alice, 'add-book', { book })).id, a.id);
  const input = {
    user_book_id: a.id,
    day: '2026-01-01',
    body: '테스트 기록입니다. 인물의 마음을 생각했어요.',
    rating: 4,
    start_page: 0,
    end_page: 40,
    total_pages: 100,
  };
  await assert.rejects(rpc(bob, 'save-reflection', input));
  let r = await rpc(alice, 'save-reflection', input);
  assert.equal((await rpc(alice, 'snapshot')).library[0].current_page, 40);
  r = await rpc(alice, 'save-reflection', { ...input, id: r.id, end_page: 30 });
  assert.equal((await rpc(alice, 'snapshot')).library[0].current_page, 30);
  await assert.rejects(rpc(alice, 'save-reflection', { ...input, end_page: 101 }));
  await assert.rejects(rpc(alice, 'claim-analysis', { id: r.id }));
  await rpc(alice, 'profile', {
    name: '',
    age_range: '',
    gender: '',
    favorite_genres: ['소설'],
    ai_consent: true,
  });
  const claim = await rpc(alice, 'claim-analysis', { id: r.id });
  await assert.rejects(rpc(alice, 'claim-analysis', { id: r.id }));
  await assert.rejects(rpc(alice, 'save-reflection', { ...input, id: r.id }));
  await assert.rejects(rpc(bob, 'delete-reflection', { id: r.id }));
  await rpc(alice, 'finish-analysis', {
    id: r.id,
    claim: claim.claim,
    analysis: { summary: '인물 감정에 주목', preferred_genres: ['소설'], evidence: '기록의 감상' },
  });
  assert.equal((await rpc(alice, 'snapshot')).reflections[0].status, 'completed');
  const snap = await rpc(alice, 'snapshot');
  await rpc(alice, 'delete-reflection', { id: r.id });
  await assert.rejects(
    rpc(alice, 'finish-analysis', { id: r.id, claim: claim.claim, analysis: {} }),
  );
  await assert.rejects(rpc(alice, 'save-recommendations', { revision: snap.revision, items: [] }));
  assert.equal((await rpc(alice, 'snapshot')).library[0].current_page, 0);
  await db.exec(
    `set role authenticated; select set_config('request.jwt.claim.sub','${alice}',false);`,
  );
  const rows = await db.query('select user_id from public.library');
  assert.equal(rows.rows.length, 1);
  assert.equal(rows.rows[0].user_id, alice);
  await assert.rejects(
    db.query('select public.readloop_mutate($1,$2,$3::jsonb)', [bob, 'clear-data', '{}']),
  );
  await assert.rejects(db.query('delete from public.library'));
  await db.exec('reset role; set role anon;');
  assert.equal(
    (
      await db.query(
        "select has_table_privilege(current_user,'public.library','SELECT') as allowed",
      )
    ).rows[0].allowed,
    false,
  );
  await db.exec('reset role; set role service_role;');
  await rpc(alice, 'clear-data');
  assert.equal((await rpc(alice, 'snapshot')).library.length, 0);
  assert.equal((await rpc(bob, 'snapshot')).library.length, 1);
  await db.exec('reset role;');
  await db.query('delete from auth.users where id=$1', [alice]);
  await assert.rejects(rpc(alice, 'snapshot'));
  await db.close();
});

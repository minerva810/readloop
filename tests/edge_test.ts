import { handler } from '../supabase/functions/readloop/index.ts';
function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}
Deno.test('unauthenticated requests cannot reach application data', async () => {
  const result = await handler(
    new Request('http://localhost', {
      method: 'POST',
      body: JSON.stringify({ action: 'snapshot' }),
    }),
  );
  assert(result.status === 401, 'should reject missing bearer token');
});
Deno.test('only POST can run actions', async () => {
  const result = await handler(new Request('http://localhost'));
  assert(result.status === 405, 'should reject GET');
});
Deno.test('unexpected browser origins are rejected before auth', async () => {
  const result = await handler(
    new Request('http://localhost', {
      method: 'POST',
      headers: { Origin: 'https://unexpected.example' },
      body: '{}',
    }),
  );
  assert(result.status === 403, 'should reject unknown origin');
});

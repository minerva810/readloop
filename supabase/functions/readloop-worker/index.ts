import { createClient } from '@supabase/supabase-js';
// Worker token is sent in Authorization, never in URL or application logs.
Deno.serve(async (req) => {
  const reply = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  if (req.method !== 'POST') return reply({ error: 'POST required' }, 405);
  const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!/^[a-f0-9]{64}$/.test(token)) return reply({ error: 'Worker authentication required' }, 401);
  const raw = await req.text();
  if (raw.length > 1_000_000) return reply({ error: 'Payload too large' }, 413);
  try {
    const { action, payload } = JSON.parse(raw);
    if (!['ping', 'claim', 'finish'].includes(action))
      return reply({ error: 'Invalid action' }, 400);
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data, error } = await admin.rpc('readloop_worker', {
      p_token: token,
      p_action: action,
      p_payload: payload || {},
    });
    if (error)
      return reply(
        { error: 'Worker request rejected' },
        error.message.includes('credential') ? 401 : 400,
      );
    return reply(data);
  } catch {
    return reply({ error: 'Worker request failed' }, 400);
  }
});

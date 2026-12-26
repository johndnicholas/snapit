import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function listObjectPaths(
  admin: ReturnType<typeof createClient>,
  prefix: string
): Promise<string[]> {
  const { data, error } = await admin.storage.from('snaps').list(prefix, { limit: 1000 });
  if (error) throw new Error(error.message);

  const paths: string[] = [];
  for (const item of data ?? []) {
    const path = `${prefix}/${item.name}`;
    if (item.id) paths.push(path);
    else paths.push(...(await listObjectPaths(admin, path)));
  }
  return paths;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  const authorization = req.headers.get('Authorization');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  if (!authorization) return json({ error: 'Not signed in.' }, 401);
  if (!serviceRoleKey || !supabaseUrl) return json({ error: 'Delete service is not configured.' }, 500);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const token = authorization.replace(/^Bearer\s+/i, '');
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) return json({ error: 'Not signed in.' }, 401);

  const userId = userData.user.id;
  try {
    const { error: logError } = await admin.from('user_logs').insert({
      user_id: userId,
      action: 8,
      message: `Account closed (${userId})`,
    });
    if (logError) throw new Error(`Could not record account closure: ${logError.message}`);

    const objectPaths = await listObjectPaths(admin, userId);
    for (let index = 0; index < objectPaths.length; index += 100) {
      const batch = objectPaths.slice(index, index + 100);
      const { error } = await admin.storage.from('snaps').remove(batch);
      if (error) throw new Error(`Could not remove snap images: ${error.message}`);
    }

    const { error: logsDeleteError } = await admin.from('user_logs').delete().eq('user_id', userId);
    if (logsDeleteError) throw new Error(`Could not remove audit logs: ${logsDeleteError.message}`);

    // Auth/profile cascade removes the user's snaps, albums, album links and memberships.
    // Shared company records are preserved by the account-deletion migration.
    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) throw new Error(deleteError.message);

    return json({ deleted: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`delete-account ${userId}:`, message);
    return json({ error: message }, 500);
  }
});

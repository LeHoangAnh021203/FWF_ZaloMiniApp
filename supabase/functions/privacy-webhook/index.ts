type WebhookPayload = Record<string, unknown>;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
};

const userTables = ['spin_tickets', 'user_vouchers', 'spin_rewards', 'tickets', 'customers'];
const userColumns = ['zalo_user_id', 'zaloUserId', 'user_id', 'userId', 'id_by_oa', 'idByOA'];

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json'
    }
  });
}

function collectStringValues(value: unknown, keys: string[], results = new Set<string>()) {
  if (!value || typeof value !== 'object') {
    return results;
  }

  for (const [key, nestedValue] of Object.entries(value as Record<string, unknown>)) {
    if (keys.includes(key) && typeof nestedValue === 'string' && nestedValue.trim()) {
      results.add(nestedValue.trim());
    }

    if (nestedValue && typeof nestedValue === 'object') {
      collectStringValues(nestedValue, keys, results);
    }
  }

  return results;
}

async function deleteRowsByUserId(supabaseUrl: string, serviceRoleKey: string, userId: string) {
  const attempts: Promise<Response>[] = [];

  for (const table of userTables) {
    for (const column of userColumns) {
      attempts.push(
        fetch(`${supabaseUrl}/rest/v1/${table}?${column}=eq.${encodeURIComponent(userId)}`, {
          method: 'DELETE',
          headers: {
            apikey: serviceRoleKey,
            authorization: `Bearer ${serviceRoleKey}`,
            Prefer: 'return=minimal'
          }
        })
      );
    }
  }

  await Promise.allSettled(attempts);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: corsHeaders
    });
  }

  if (req.method === 'GET') {
    return jsonResponse({ ok: true, service: 'privacy-webhook' });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, message: 'Use POST' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ ok: false, message: 'Missing Supabase environment variables' }, 500);
  }

  const payload = (await req.json().catch(() => ({}))) as WebhookPayload;
  const userIds = collectStringValues(payload, userColumns);

  for (const userId of userIds) {
    await deleteRowsByUserId(supabaseUrl, serviceRoleKey, userId);
  }

  return jsonResponse({
    ok: true,
    processedUserIds: userIds.size
  });
});

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-zalo-user-id',
  'Access-Control-Allow-Methods': 'GET, OPTIONS'
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json'
    }
  });
}

function getSupabaseEnv() {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing Supabase environment variables');
  }

  return { supabaseUrl, serviceRoleKey };
}

function restHeaders(serviceRoleKey: string, extraHeaders: Record<string, string> = {}) {
  return {
    apikey: serviceRoleKey,
    authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
    ...extraHeaders
  };
}

async function countTickets(supabaseUrl: string, serviceRoleKey: string, zaloUserId: string, status: 'AVAILABLE' | 'USED') {
  const response = await fetch(
    `${supabaseUrl}/rest/v1/spin_tickets?zalo_user_id=eq.${encodeURIComponent(zaloUserId)}&source=eq.FOLLOW_OA&status=eq.${status}&select=id`,
    {
      headers: restHeaders(serviceRoleKey, { Prefer: 'count=exact' })
    }
  );

  if (!response.ok) {
    throw new Error('Could not load spin tickets');
  }

  const range = response.headers.get('content-range') ?? '';
  const total = Number(range.split('/')[1]);

  return Number.isFinite(total) ? Math.min(total, 1) : 0;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== 'GET') {
    return jsonResponse({ code: 'METHOD_NOT_ALLOWED', message: 'Use GET' }, 405);
  }

  const zaloUserId = req.headers.get('x-zalo-user-id') ?? '';

  if (!zaloUserId) {
    return jsonResponse({ code: 'BAD_REQUEST', message: 'Missing x-zalo-user-id header' }, 400);
  }

  try {
    const { supabaseUrl, serviceRoleKey } = getSupabaseEnv();

    const [availableTickets, usedTickets] = await Promise.all([
      countTickets(supabaseUrl, serviceRoleKey, zaloUserId, 'AVAILABLE'),
      countTickets(supabaseUrl, serviceRoleKey, zaloUserId, 'USED')
    ]);

    return jsonResponse({
      availableTickets: usedTickets > 0 ? 0 : availableTickets,
      usedTickets
    });
  } catch (error) {
    return jsonResponse(
      {
        code: 'DATABASE_ERROR',
        message: error instanceof Error ? error.message : 'Could not load spin tickets'
      },
      500
    );
  }
});

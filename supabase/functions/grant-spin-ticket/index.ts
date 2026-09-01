type CustomerPayload = {
  zaloUserId?: string;
  idByOA?: string;
  name?: string;
  avatar?: string;
  followedOA?: boolean;
  wasAlreadyFollowedOA?: boolean;
};

type CustomerRow = {
  zalo_user_id?: string;
  followed_oa?: boolean | null;
  follow_count?: number | null;
  unfollow_count?: number | null;
};

const ALREADY_FOLLOWED_MESSAGE =
  'Cảm ơn vì bạn đã quan tâm và luôn đồng hành trên chặng đường phát triển của Face Wash Fox. Hãy tiếp tục theo dõi chúng tôi để nhận những thông báo về ưu đãi, sự kiện kèm những phần quà hấp dẫn sắp tới nhé!!!';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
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

async function insertFollowEvent(
  supabaseUrl: string,
  serviceRoleKey: string,
  payload: CustomerPayload,
  eventType: 'FOLLOW' | 'UNFOLLOW'
) {
  const response = await fetch(`${supabaseUrl}/rest/v1/customer_follow_events`, {
    method: 'POST',
    headers: restHeaders(serviceRoleKey, { Prefer: 'return=minimal' }),
    body: JSON.stringify({
      zalo_user_id: payload.zaloUserId,
      id_by_oa: payload.idByOA ?? payload.zaloUserId,
      event_type: eventType,
      followed_oa: eventType === 'FOLLOW',
      source: 'GRANT_SPIN_TICKET'
    })
  });

  if (!response.ok) {
    throw new Error('Could not save follow event');
  }
}

async function upsertCustomer(
  supabaseUrl: string,
  serviceRoleKey: string,
  payload: CustomerPayload,
  existingCustomer: CustomerRow | undefined
) {
  const now = new Date().toISOString();
  const followedOA = payload.followedOA ?? true;
  const existingFollowedOA = existingCustomer?.followed_oa === true;
  const isNewCustomer = !existingCustomer?.zalo_user_id;
  const shouldRecordFollow = followedOA && (isNewCustomer || !existingFollowedOA);
  const shouldRecordUnfollow = !followedOA && !isNewCustomer && existingFollowedOA;
  const followCount = Math.max(0, Number(existingCustomer?.follow_count ?? 0)) + (shouldRecordFollow ? 1 : 0);
  const unfollowCount = Math.max(0, Number(existingCustomer?.unfollow_count ?? 0)) + (shouldRecordUnfollow ? 1 : 0);
  const response = await fetch(`${supabaseUrl}/rest/v1/customers?on_conflict=zalo_user_id`, {
    method: 'POST',
    headers: restHeaders(serviceRoleKey, { Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify({
      zalo_user_id: payload.zaloUserId,
      id_by_oa: payload.idByOA ?? payload.zaloUserId,
      name: payload.name ?? null,
      avatar: payload.avatar ?? null,
      followed_oa: followedOA,
      follow_count: followCount,
      unfollow_count: unfollowCount,
      last_followed_at: shouldRecordFollow ? now : undefined,
      last_unfollowed_at: shouldRecordUnfollow ? now : undefined,
      updated_at: now
    })
  });

  if (!response.ok) {
    throw new Error('Could not save customer');
  }

  if (shouldRecordFollow) {
    await insertFollowEvent(supabaseUrl, serviceRoleKey, payload, 'FOLLOW');
  }

  if (shouldRecordUnfollow) {
    await insertFollowEvent(supabaseUrl, serviceRoleKey, payload, 'UNFOLLOW');
  }
}

async function getCustomer(supabaseUrl: string, serviceRoleKey: string, zaloUserId: string) {
  const response = await fetch(
    `${supabaseUrl}/rest/v1/customers?zalo_user_id=eq.${encodeURIComponent(zaloUserId)}&select=zalo_user_id,followed_oa,follow_count,unfollow_count&limit=1`,
    {
      headers: restHeaders(serviceRoleKey)
    }
  );

  const body = await response.json().catch(() => null);

  if (!response.ok || !Array.isArray(body)) {
    return null;
  }

  return body[0] as CustomerRow | undefined;
}

async function hasFollowTicket(supabaseUrl: string, serviceRoleKey: string, zaloUserId: string) {
  const response = await fetch(
    `${supabaseUrl}/rest/v1/spin_tickets?zalo_user_id=eq.${encodeURIComponent(zaloUserId)}&source=eq.FOLLOW_OA&select=id&limit=1`,
    {
      headers: restHeaders(serviceRoleKey)
    }
  );
  const body = await response.json().catch(() => null);

  if (!response.ok || !Array.isArray(body)) {
    throw new Error('Could not load spin tickets');
  }

  return Boolean(body[0]);
}

async function grantFollowTicket(supabaseUrl: string, serviceRoleKey: string, payload: CustomerPayload) {
  const existingResponse = await fetch(
    `${supabaseUrl}/rest/v1/spin_tickets?zalo_user_id=eq.${encodeURIComponent(payload.zaloUserId ?? '')}&source=eq.FOLLOW_OA&select=*&order=created_at.asc&limit=1`,
    {
      headers: restHeaders(serviceRoleKey)
    }
  );
  const existingBody = await existingResponse.json().catch(() => null);

  if (existingResponse.ok && Array.isArray(existingBody) && existingBody[0]) {
    return { ticket: existingBody[0], created: false };
  }

  const response = await fetch(`${supabaseUrl}/rest/v1/spin_tickets`, {
    method: 'POST',
    headers: restHeaders(serviceRoleKey, { Prefer: 'return=representation' }),
    body: JSON.stringify({
      zalo_user_id: payload.zaloUserId,
      id_by_oa: payload.idByOA ?? payload.zaloUserId,
      source: 'FOLLOW_OA',
      status: 'AVAILABLE'
    })
  });

  const body = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(typeof body?.message === 'string' ? body.message : 'Could not grant spin ticket');
  }

  return { ticket: Array.isArray(body) ? body[0] : null, created: true };
}

async function countAvailableTickets(supabaseUrl: string, serviceRoleKey: string, zaloUserId: string) {
  const response = await fetch(
    `${supabaseUrl}/rest/v1/spin_tickets?zalo_user_id=eq.${encodeURIComponent(zaloUserId)}&source=eq.FOLLOW_OA&status=eq.AVAILABLE&select=id`,
    {
      headers: restHeaders(serviceRoleKey, { Prefer: 'count=exact' })
    }
  );

  if (!response.ok) {
    return 0;
  }

  const range = response.headers.get('content-range') ?? '';
  const total = Number(range.split('/')[1]);

  return Number.isFinite(total) ? Math.min(total, 1) : 0;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ code: 'METHOD_NOT_ALLOWED', message: 'Use POST' }, 405);
  }

  const payload = (await req.json().catch(() => ({}))) as CustomerPayload;

  if (!payload.zaloUserId) {
    return jsonResponse({ code: 'BAD_REQUEST', message: 'Missing zaloUserId' }, 400);
  }

  try {
    const { supabaseUrl, serviceRoleKey } = getSupabaseEnv();
    const existingCustomer = await getCustomer(supabaseUrl, serviceRoleKey, payload.zaloUserId);
    const alreadyHasFollowTicket = await hasFollowTicket(supabaseUrl, serviceRoleKey, payload.zaloUserId);
    const wasAlreadyFollowedOA =
      payload.wasAlreadyFollowedOA === true ||
      existingCustomer?.followed_oa === true ||
      Number(existingCustomer?.follow_count ?? 0) > 0 ||
      alreadyHasFollowTicket;

    await upsertCustomer(supabaseUrl, serviceRoleKey, payload, existingCustomer);

    if (wasAlreadyFollowedOA) {
      return jsonResponse(
        {
          code: 'ALREADY_FOLLOWED_OA',
          message: ALREADY_FOLLOWED_MESSAGE
        },
        409
      );
    }

    const { ticket, created } = await grantFollowTicket(supabaseUrl, serviceRoleKey, payload);
    const totalTickets = await countAvailableTickets(supabaseUrl, serviceRoleKey, payload.zaloUserId);

    return jsonResponse({
      ticketId: ticket?.id ?? '',
      totalTickets,
      message: created ? 'Đã cấp 1 vé quay.' : 'Bạn đã nhận vé quay trước đó.'
    });
  } catch (error) {
    return jsonResponse(
      {
        code: 'DATABASE_ERROR',
        message: error instanceof Error ? error.message : 'Could not grant spin ticket'
      },
      500
    );
  }
});

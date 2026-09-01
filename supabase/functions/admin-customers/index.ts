type CustomerRow = {
  zalo_user_id?: string;
  id_by_oa?: string | null;
  name?: string | null;
  avatar?: string | null;
  followed_oa?: boolean | null;
  follow_count?: number | null;
  unfollow_count?: number | null;
  last_followed_at?: string | null;
  last_unfollowed_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

const DEFAULT_ADMIN_USER_IDS = ['2657051291557054791'];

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

function getAdminUserIds() {
  const rawAdminIds = Deno.env.get('ADMIN_ZALO_USER_IDS') ?? DEFAULT_ADMIN_USER_IDS.join(',');

  return rawAdminIds
    .split(',')
    .map((userId) => userId.trim())
    .filter(Boolean);
}

function isAdmin(zaloUserId: string) {
  const adminUserIds = getAdminUserIds();
  return adminUserIds.includes('*') || adminUserIds.includes(zaloUserId);
}

function getSupabaseEnv() {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing Supabase environment variables');
  }

  return { supabaseUrl, serviceRoleKey };
}

function restHeaders(serviceRoleKey: string) {
  return {
    apikey: serviceRoleKey,
    authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json'
  };
}

function normalizeCustomer(row: CustomerRow) {
  return {
    zaloUserId: row.zalo_user_id ?? '',
    idByOA: row.id_by_oa ?? undefined,
    name: row.name ?? 'Khách hàng Zalo',
    avatar: row.avatar ?? '',
    followedOA: row.followed_oa === true,
    followCount: Math.max(0, Number(row.follow_count ?? 0)),
    unfollowCount: Math.max(0, Number(row.unfollow_count ?? 0)),
    lastFollowedAt: row.last_followed_at ?? undefined,
    lastUnfollowedAt: row.last_unfollowed_at ?? undefined,
    createdAt: row.created_at ?? '',
    updatedAt: row.updated_at ?? ''
  };
}

function isRealCustomerRow(row: CustomerRow) {
  const zaloUserId = row.zalo_user_id ?? '';
  const idByOA = row.id_by_oa ?? '';
  const name = row.name?.trim().toLowerCase() ?? '';
  const avatar = row.avatar ?? '';

  return Boolean(
    zaloUserId &&
      !zaloUserId.startsWith('test-') &&
      !zaloUserId.startsWith('codex-test') &&
      !zaloUserId.startsWith('__') &&
      !idByOA.startsWith('test-') &&
      !idByOA.startsWith('codex-test') &&
      !idByOA.startsWith('oa_mock_') &&
      !idByOA.startsWith('__') &&
      name !== 'test user' &&
      name !== 'user name' &&
      !name.includes('reviewer') &&
      !avatar.includes('/static/images/avatar.png')
  );
}

async function loadCustomerRows(supabaseUrl: string, serviceRoleKey: string) {
  let response = await fetch(
    `${supabaseUrl}/rest/v1/customers?select=zalo_user_id,id_by_oa,name,avatar,followed_oa,follow_count,unfollow_count,last_followed_at,last_unfollowed_at,created_at,updated_at&order=created_at.desc&limit=200`,
    {
      method: 'GET',
      headers: restHeaders(serviceRoleKey)
    }
  );
  let body = await response.json().catch(() => null);

  if (!response.ok) {
    response = await fetch(
      `${supabaseUrl}/rest/v1/customers?select=zalo_user_id,id_by_oa,name,avatar,followed_oa,created_at,updated_at&order=created_at.desc&limit=200`,
      {
        method: 'GET',
        headers: restHeaders(serviceRoleKey)
      }
    );
    body = await response.json().catch(() => null);
  }

  if (!response.ok || !Array.isArray(body)) {
    throw new Error('Không thể tải danh sách khách hàng.');
  }

  return body as CustomerRow[];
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

  if (!isAdmin(zaloUserId)) {
    return jsonResponse({ code: 'FORBIDDEN', message: 'Bạn không có quyền xem danh sách khách hàng.' }, 403);
  }

  try {
    const { supabaseUrl, serviceRoleKey } = getSupabaseEnv();
    const body = await loadCustomerRows(supabaseUrl, serviceRoleKey);

    return jsonResponse(body.filter(isRealCustomerRow).map(normalizeCustomer));
  } catch (error) {
    return jsonResponse(
      {
        code: 'DATABASE_ERROR',
        message: error instanceof Error ? error.message : 'Không thể tải danh sách khách hàng.'
      },
      500
    );
  }
});

type VoucherRow = {
  id: string;
  code: string;
  reward_name: string;
  discount: string;
  started_date: string | null;
  expired_date: string;
  remaining_quantity: number | null;
};

const DEFAULT_ADMIN_USER_IDS = ['2657051291557054791'];

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-zalo-user-id, x-test-unlimited-spin',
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

async function hasUsedFollowTicket(supabaseUrl: string, serviceRoleKey: string, zaloUserId: string) {
  const response = await fetch(
    `${supabaseUrl}/rest/v1/spin_tickets?zalo_user_id=eq.${encodeURIComponent(zaloUserId)}&source=eq.FOLLOW_OA&status=eq.USED&select=id&limit=1`,
    {
      headers: restHeaders(serviceRoleKey)
    }
  );

  const body = await response.json().catch(() => null);

  if (!response.ok || !Array.isArray(body)) {
    throw new Error('Could not load spin ticket');
  }

  return Boolean(body[0]);
}

async function loadAvailableTicket(supabaseUrl: string, serviceRoleKey: string, zaloUserId: string) {
  const response = await fetch(
    `${supabaseUrl}/rest/v1/spin_tickets?zalo_user_id=eq.${encodeURIComponent(zaloUserId)}&source=eq.FOLLOW_OA&status=eq.AVAILABLE&select=*&order=created_at.asc&limit=1`,
    {
      headers: restHeaders(serviceRoleKey)
    }
  );

  const body = await response.json().catch(() => null);

  if (!response.ok || !Array.isArray(body)) {
    throw new Error('Could not load spin ticket');
  }

  return body[0] as { id: string } | undefined;
}

async function ensureCustomer(supabaseUrl: string, serviceRoleKey: string, zaloUserId: string) {
  const response = await fetch(`${supabaseUrl}/rest/v1/customers?on_conflict=zalo_user_id`, {
    method: 'POST',
    headers: restHeaders(serviceRoleKey, { Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify({
      zalo_user_id: zaloUserId,
      id_by_oa: zaloUserId,
      followed_oa: true,
      updated_at: new Date().toISOString()
    })
  });

  if (!response.ok) {
    throw new Error('Could not save customer');
  }
}

async function prepareTestingSpin(supabaseUrl: string, serviceRoleKey: string, zaloUserId: string) {
  await ensureCustomer(supabaseUrl, serviceRoleKey, zaloUserId);
}

async function loadAvailableVouchers(supabaseUrl: string, serviceRoleKey: string) {
  const now = new Date().toISOString();
  const response = await fetch(
    `${supabaseUrl}/rest/v1/vouchers?status=eq.ACTIVE&expired_date=gte.${encodeURIComponent(now)}&select=*`,
    {
      headers: restHeaders(serviceRoleKey)
    }
  );

  const body = await response.json().catch(() => null);

  if (!response.ok || !Array.isArray(body)) {
    throw new Error('Could not load vouchers');
  }

  const currentTime = new Date(now).getTime();

  return (body as VoucherRow[]).filter((voucher) => {
    const startedTime = voucher.started_date ? new Date(voucher.started_date).getTime() : currentTime;
    const hasStarted = Number.isNaN(startedTime) || startedTime <= currentTime;
    const hasQuantity = voucher.remaining_quantity === null || voucher.remaining_quantity > 0;

    return hasStarted && hasQuantity;
  });
}

function pickVoucherWithEqualRewardChance(vouchers: VoucherRow[]) {
  const rewardGroups = new Map<string, VoucherRow[]>();

  vouchers.forEach((voucher) => {
    const group = rewardGroups.get(voucher.reward_name) ?? [];
    group.push(voucher);
    rewardGroups.set(voucher.reward_name, group);
  });

  const groups = [...rewardGroups.values()];
  const selectedGroup = groups[Math.floor(Math.random() * groups.length)];

  return selectedGroup[Math.floor(Math.random() * selectedGroup.length)];
}

async function markTicketUsed(supabaseUrl: string, serviceRoleKey: string, ticketId: string) {
  const response = await fetch(`${supabaseUrl}/rest/v1/spin_tickets?id=eq.${encodeURIComponent(ticketId)}`, {
    method: 'PATCH',
    headers: restHeaders(serviceRoleKey, { Prefer: 'return=minimal' }),
    body: JSON.stringify({
      status: 'USED',
      used_at: new Date().toISOString()
    })
  });

  if (!response.ok) {
    throw new Error('Could not use spin ticket');
  }
}

async function decrementVoucherQuantity(supabaseUrl: string, serviceRoleKey: string, voucher: VoucherRow) {
  if (voucher.remaining_quantity === null) {
    return;
  }

  const response = await fetch(`${supabaseUrl}/rest/v1/vouchers?id=eq.${encodeURIComponent(voucher.id)}`, {
    method: 'PATCH',
    headers: restHeaders(serviceRoleKey, { Prefer: 'return=minimal' }),
    body: JSON.stringify({
      remaining_quantity: Math.max(voucher.remaining_quantity - 1, 0),
      updated_at: new Date().toISOString()
    })
  });

  if (!response.ok) {
    throw new Error('Could not update voucher quantity');
  }
}

async function createUserVoucher(
  supabaseUrl: string,
  serviceRoleKey: string,
  zaloUserId: string,
  ticketId: string | null,
  voucher: VoucherRow
) {
  const response = await fetch(`${supabaseUrl}/rest/v1/user_vouchers`, {
    method: 'POST',
    headers: restHeaders(serviceRoleKey, { Prefer: 'return=representation' }),
    body: JSON.stringify({
      zalo_user_id: zaloUserId,
      voucher_id: voucher.id,
      spin_ticket_id: ticketId,
      code: voucher.code,
      reward_name: voucher.reward_name,
      discount: voucher.discount,
      started_date: voucher.started_date,
      expired_date: voucher.expired_date,
      status: 'ACTIVE'
    })
  });

  const body = await response.json().catch(() => null);

  if (!response.ok || !Array.isArray(body)) {
    throw new Error('Could not save user voucher');
  }

  return body[0] as { code: string };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ code: 'METHOD_NOT_ALLOWED', message: 'Use POST' }, 405);
  }

  const zaloUserId = req.headers.get('x-zalo-user-id') ?? '';
  const requestedUnlimitedSpin = req.headers.get('x-test-unlimited-spin') === '1';

  if (!zaloUserId) {
    return jsonResponse({ code: 'BAD_REQUEST', message: 'Missing x-zalo-user-id header' }, 400);
  }

  try {
    const { supabaseUrl, serviceRoleKey } = getSupabaseEnv();
    const testUnlimitedSpin = requestedUnlimitedSpin && isAdmin(zaloUserId);

    if (testUnlimitedSpin) {
      await prepareTestingSpin(supabaseUrl, serviceRoleKey, zaloUserId);
    }

    const alreadyUsedFollowTicket = testUnlimitedSpin
      ? false
      : await hasUsedFollowTicket(supabaseUrl, serviceRoleKey, zaloUserId);
    const ticket =
      testUnlimitedSpin || alreadyUsedFollowTicket
        ? null
        : await loadAvailableTicket(supabaseUrl, serviceRoleKey, zaloUserId);

    if (!testUnlimitedSpin && (alreadyUsedFollowTicket || !ticket)) {
      return jsonResponse({ code: 'OUT_OF_TICKET', message: 'Bạn không còn vé quay.' }, 400);
    }

    const vouchers = await loadAvailableVouchers(supabaseUrl, serviceRoleKey);

    if (vouchers.length === 0) {
      return jsonResponse({ code: 'OUT_OF_STOCK', message: 'Chương trình đã tạm dừng, quay lại đợt sau nhé.' }, 400);
    }

    const voucher = pickVoucherWithEqualRewardChance(vouchers);

    if (ticket) {
      await markTicketUsed(supabaseUrl, serviceRoleKey, ticket.id);
    }
    await decrementVoucherQuantity(supabaseUrl, serviceRoleKey, voucher);
    const userVoucher = await createUserVoucher(supabaseUrl, serviceRoleKey, zaloUserId, ticket?.id ?? null, voucher);

    return jsonResponse({
      rewardCode: userVoucher.code,
      rewardName: voucher.reward_name,
      rewardValue: voucher.discount,
      message: 'Bạn đã nhận voucher thành công.'
    });
  } catch (error) {
    return jsonResponse(
      {
        code: 'DATABASE_ERROR',
        message: error instanceof Error ? error.message : 'Không thể quay lúc này.'
      },
      500
    );
  }
});

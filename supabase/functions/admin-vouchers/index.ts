type AdminVoucherPayload = {
  codes?: string[];
  rewardName?: string;
  discount?: string;
  startedDate?: string;
  expiredDate?: string;
  remainingQuantity?: number;
  items?: AdminVoucherPayload[];
};

const DEFAULT_ADMIN_USER_IDS = ['2657051291557054791'];

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-zalo-user-id',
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

function restHeaders(serviceRoleKey: string, extraHeaders: Record<string, string> = {}) {
  return {
    apikey: serviceRoleKey,
    authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
    ...extraHeaders
  };
}

function normalizeCodes(codes: string[]) {
  return [
    ...new Set(
      codes
        .map((code) => code.trim().toUpperCase())
        .filter((code) => /^[A-Z0-9]{4,24}$/.test(code))
    )
  ];
}

function normalizeDate(date: string, boundary: 'start' | 'end') {
  const trimmedDate = date.trim();
  const dateValue =
    /^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)
      ? `${trimmedDate}T${boundary === 'start' ? '00:00:00' : '23:59:59'}+07:00`
      : trimmedDate;
  const parsedDate = new Date(dateValue);

  if (Number.isNaN(parsedDate.getTime())) {
    throw new Error(boundary === 'start' ? 'Ngày bắt đầu không hợp lệ.' : 'Ngày kết thúc không hợp lệ.');
  }

  return parsedDate.toISOString();
}

async function findExistingVoucherCodes(supabaseUrl: string, serviceRoleKey: string, codes: string[]) {
  const codeFilter = codes.join(',');
  const response = await fetch(
    `${supabaseUrl}/rest/v1/vouchers?select=code&code=in.(${codeFilter})`,
    {
      method: 'GET',
      headers: restHeaders(serviceRoleKey)
    }
  );
  const body = await response.json().catch(() => null);

  if (!response.ok || !Array.isArray(body)) {
    throw new Error('Không thể kiểm tra mã voucher trùng.');
  }

  return body.map((voucher: { code?: string }) => voucher.code).filter(Boolean);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ code: 'METHOD_NOT_ALLOWED', message: 'Use POST' }, 405);
  }

  const zaloUserId = req.headers.get('x-zalo-user-id') ?? '';

  if (!zaloUserId) {
    return jsonResponse({ code: 'BAD_REQUEST', message: 'Missing x-zalo-user-id header' }, 400);
  }

  if (!isAdmin(zaloUserId)) {
    return jsonResponse({ code: 'FORBIDDEN', message: 'Bạn không có quyền cập nhật voucher.' }, 403);
  }

  const payload = (await req.json().catch(() => ({}))) as AdminVoucherPayload;
  const rawItems =
    Array.isArray(payload.items) && payload.items.length > 0
      ? payload.items
      : [
          {
            codes: payload.codes,
            rewardName: payload.rewardName,
            discount: payload.discount,
            startedDate: payload.startedDate,
            expiredDate: payload.expiredDate,
            remainingQuantity: payload.remainingQuantity
          }
        ];
  const items = rawItems
    .map((item) => ({
      codes: normalizeCodes(item.codes ?? []),
      rewardName: item.rewardName?.trim() ?? '',
      discount: item.discount?.trim() ?? '',
      startedDate: item.startedDate ?? payload.startedDate ?? '',
      expiredDate: item.expiredDate ?? payload.expiredDate ?? '',
      remainingQuantity: Math.max(0, Number(item.remainingQuantity ?? 1))
    }))
    .filter((item) => item.codes.length > 0);
  const codes = [...new Set(items.flatMap((item) => item.codes))];

  if (codes.length === 0) {
    return jsonResponse({ code: 'BAD_REQUEST', message: 'Vui lòng nhập ít nhất 1 mã voucher hợp lệ.' }, 400);
  }

  if (items.some((item) => !item.rewardName)) {
    return jsonResponse({ code: 'BAD_REQUEST', message: 'Vui lòng chọn phần quà cho voucher.' }, 400);
  }

  if (items.some((item) => !item.discount)) {
    return jsonResponse({ code: 'BAD_REQUEST', message: 'Vui lòng nhập giá trị voucher.' }, 400);
  }

  if (items.some((item) => !item.startedDate || !item.expiredDate)) {
    return jsonResponse({ code: 'BAD_REQUEST', message: 'Vui lòng chọn ngày bắt đầu và ngày kết thúc sử dụng voucher.' }, 400);
  }

  try {
    const { supabaseUrl, serviceRoleKey } = getSupabaseEnv();
    const existingCodes = await findExistingVoucherCodes(supabaseUrl, serviceRoleKey, codes);

    if (existingCodes.length > 0) {
      return jsonResponse(
        {
          code: 'DUPLICATE_VOUCHER',
          message: `Các mã này đã tồn tại trong hệ thống: ${existingCodes.join(', ')}.`
        },
        409
      );
    }

    const now = new Date().toISOString();
    const rows = items.flatMap((item) => {
      const startedDate = normalizeDate(item.startedDate, 'start');
      const expiredDate = normalizeDate(item.expiredDate, 'end');

      if (new Date(startedDate).getTime() > new Date(expiredDate).getTime()) {
        throw new Error('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
      }

      return item.codes.map((code) => ({
        code,
        reward_name: item.rewardName,
        discount: item.discount,
        started_date: startedDate,
        expired_date: expiredDate,
        status: 'ACTIVE',
        remaining_quantity: item.remainingQuantity,
        updated_at: now
      }));
    });

    const response = await fetch(`${supabaseUrl}/rest/v1/vouchers`, {
      method: 'POST',
      headers: restHeaders(serviceRoleKey, { Prefer: 'return=representation' }),
      body: JSON.stringify(rows)
    });

    const body = await response.json().catch(() => null);

    if (!response.ok || !Array.isArray(body)) {
      throw new Error('Không thể cập nhật voucher.');
    }

    return jsonResponse({
      upserted: body.length,
      codes,
      message: `Đã cập nhật ${body.length} voucher.`
    });
  } catch (error) {
    return jsonResponse(
      {
        code: 'DATABASE_ERROR',
        message: error instanceof Error ? error.message : 'Không thể cập nhật voucher.'
      },
      500
    );
  }
});

type VoucherRow = Record<string, unknown>;

type ExternalVoucherRow = {
  Code?: string;
  NUse?: number | string | null;
  OrderCount?: number | string | null;
};

type ExternalVoucherResponse = {
  success?: boolean;
  data?: {
    list?: ExternalVoucherRow[];
  };
};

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

function getString(row: VoucherRow, keys: string[]) {
  for (const key of keys) {
    const value = row[key];

    if (typeof value === 'string' && value.trim()) {
      return value;
    }
  }

  return '';
}

function normalizeVoucher(row: VoucherRow) {
  const id = getString(row, ['id', 'voucher_id']);
  const code = getString(row, ['code', 'reward_code', 'voucher_code', 'rewardCode']);
  const rewardName = getString(row, ['rewardName', 'reward_name', 'name']);
  const discount = getString(row, ['discount', 'reward_value', 'value', 'rewardValue']);
  const startedDate = getString(row, ['startedDate', 'started_date', 'starts_at', 'start_date']);
  const expiredDate = getString(row, ['expiredDate', 'expired_date', 'expires_at', 'expiry_date']);
  const status = (getString(row, ['status']) || 'ACTIVE').toUpperCase();
  const remainingQuantityValue = row.remaining_quantity ?? row.remainingQuantity;
  const remainingQuantity =
    typeof remainingQuantityValue === 'number'
      ? remainingQuantityValue
      : typeof remainingQuantityValue === 'string'
        ? Number(remainingQuantityValue)
        : null;

  return {
    id,
    code,
    rewardName,
    discount,
    startedDate,
    expiredDate,
    status,
    remainingQuantity: Number.isFinite(remainingQuantity) ? remainingQuantity : null
  };
}

function getFaceWashFoxVoucherApiUrl(code: string) {
  const baseUrl = Deno.env.get('FWF_VOUCHER_API_URL') ?? 'https://app.facewashfox.com/api/v3/voucher';
  const params = [
    'cmd=get',
    '(filter)NUse=2',
    '(filter)ForMemberID=',
    '(filter)VoucherCampaignID=',
    `(filter)key=${encodeURIComponent(code)}`,
    '(filter)ForMemberGroupID=',
    'Pi=1',
    'Ps=30'
  ];

  return `${baseUrl}?${params.join('&')}`;
}

function getFaceWashFoxVoucherApiHeaders() {
  const headers: Record<string, string> = {
    accept: 'application/json'
  };
  const cookie = Deno.env.get('FWF_VOUCHER_API_COOKIE');
  const authorization = Deno.env.get('FWF_VOUCHER_API_AUTHORIZATION');
  const extraHeaders = Deno.env.get('FWF_VOUCHER_API_HEADERS');

  if (cookie) {
    headers.cookie = cookie;
  }

  if (authorization) {
    headers.authorization = authorization;
  }

  if (extraHeaders) {
    try {
      Object.assign(headers, JSON.parse(extraHeaders));
    } catch {
      // Ignore malformed optional headers so voucher loading still works.
    }
  }

  return headers;
}

function getUpperCode(row: VoucherRow) {
  return getString(row, ['code', 'reward_code', 'voucher_code', 'rewardCode']).trim().toUpperCase();
}

function toNumber(value: unknown) {
  if (typeof value === 'number') {
    return value;
  }

  if (typeof value === 'string' && value.trim()) {
    return Number(value);
  }

  return 0;
}

function isExternalVoucherUsed(row: ExternalVoucherRow) {
  return toNumber(row.NUse) > 0 || toNumber(row.OrderCount) > 0;
}

async function isVoucherUsedInFaceWashFoxAdmin(code: string) {
  const response = await fetch(getFaceWashFoxVoucherApiUrl(code), {
    method: 'POST',
    headers: getFaceWashFoxVoucherApiHeaders()
  });
  const body = (await response.json().catch(() => null)) as ExternalVoucherResponse | null;

  if (!response.ok || !body?.success || !Array.isArray(body.data?.list)) {
    throw new Error('Could not sync voucher status from Face Wash Fox admin');
  }

  return body.data.list.some((voucher) => voucher.Code?.trim().toUpperCase() === code && isExternalVoucherUsed(voucher));
}

async function markUserVouchersUsed(
  supabaseUrl: string,
  serviceRoleKey: string,
  zaloUserId: string,
  codes: string[]
) {
  if (codes.length === 0) {
    return;
  }

  const codeFilter = codes.join(',');
  const usedAt = new Date().toISOString();
  const response = await fetch(
    `${supabaseUrl}/rest/v1/user_vouchers?zalo_user_id=eq.${encodeURIComponent(zaloUserId)}&code=in.(${codeFilter})`,
    {
      method: 'PATCH',
      headers: {
        apikey: serviceRoleKey,
        authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify({
        status: 'USED',
        used_at: usedAt
      })
    }
  );

  if (!response.ok) {
    throw new Error('Could not update synced voucher statuses');
  }
}

async function markSystemVouchersUsed(supabaseUrl: string, serviceRoleKey: string, codes: string[]) {
  if (codes.length === 0) {
    return;
  }

  const codeFilter = codes.join(',');
  const now = new Date().toISOString();
  const response = await fetch(`${supabaseUrl}/rest/v1/vouchers?code=in.(${codeFilter})`, {
    method: 'PATCH',
    headers: {
      apikey: serviceRoleKey,
      authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal'
    },
    body: JSON.stringify({
      status: 'USED',
      remaining_quantity: 0,
      updated_at: now
    })
  });

  if (!response.ok) {
    throw new Error('Could not update synced system voucher statuses');
  }
}

async function syncUsedVoucherStatuses(
  supabaseUrl: string,
  serviceRoleKey: string,
  zaloUserId: string,
  rows: VoucherRow[]
) {
  if (Deno.env.get('FWF_VOUCHER_API_SYNC_DISABLED') === '1') {
    return rows;
  }

  const codes = [
    ...new Set(
      rows
        .filter((row) => getString(row, ['status']).toUpperCase() !== 'USED')
        .map(getUpperCode)
        .filter((code) => /^[A-Z0-9]{4,24}$/.test(code))
    )
  ];

  if (codes.length === 0) {
    return rows;
  }

  const usedCodes: string[] = [];

  try {
    for (const code of codes) {
      if (await isVoucherUsedInFaceWashFoxAdmin(code)) {
        usedCodes.push(code);
      }
    }

    await markUserVouchersUsed(supabaseUrl, serviceRoleKey, zaloUserId, usedCodes);
    await markSystemVouchersUsed(supabaseUrl, serviceRoleKey, usedCodes);
  } catch {
    return rows;
  }

  if (usedCodes.length === 0) {
    return rows;
  }

  const usedCodeSet = new Set(usedCodes);

  return rows.map((row) =>
    usedCodeSet.has(getUpperCode(row))
      ? {
          ...row,
          status: 'USED',
          used_at: row.used_at ?? new Date().toISOString()
        }
      : row
  );
}

async function syncSystemUsedVoucherStatuses(supabaseUrl: string, serviceRoleKey: string, rows: VoucherRow[]) {
  if (Deno.env.get('FWF_VOUCHER_API_SYNC_DISABLED') === '1') {
    return rows;
  }

  const codes = [
    ...new Set(
      rows
        .filter((row) => getString(row, ['status']).toUpperCase() !== 'USED')
        .map(getUpperCode)
        .filter((code) => /^[A-Z0-9]{4,24}$/.test(code))
    )
  ];

  if (codes.length === 0) {
    return rows;
  }

  const usedCodes: string[] = [];

  try {
    for (const code of codes) {
      if (await isVoucherUsedInFaceWashFoxAdmin(code)) {
        usedCodes.push(code);
      }
    }

    await markSystemVouchersUsed(supabaseUrl, serviceRoleKey, usedCodes);
  } catch {
    return rows;
  }

  if (usedCodes.length === 0) {
    return rows;
  }

  const usedCodeSet = new Set(usedCodes);

  return rows.map((row) =>
    usedCodeSet.has(getUpperCode(row))
      ? {
          ...row,
          status: 'USED',
          remaining_quantity: 0,
          updated_at: new Date().toISOString()
        }
      : row
  );
}

function mergeUsedUserVouchersIntoSystemVouchers(systemRows: VoucherRow[], usedUserRows: VoucherRow[]) {
  const mergedRowsByCode = new Map<string, VoucherRow>();

  systemRows.forEach((row) => {
    const code = getUpperCode(row);

    if (code) {
      mergedRowsByCode.set(code, row);
    }
  });

  usedUserRows.forEach((usedRow) => {
    const code = getUpperCode(usedRow);

    if (!code) {
      return;
    }

    const systemRow = mergedRowsByCode.get(code);
    mergedRowsByCode.set(code, {
      ...(systemRow ?? {}),
      ...usedRow,
      id: systemRow?.id ?? usedRow.id,
      voucher_id: systemRow?.id ?? usedRow.voucher_id,
      status: 'USED',
      remaining_quantity: 0
    });
  });

  return [...mergedRowsByCode.values()];
}

async function loadRowsFromPath(supabaseUrl: string, serviceRoleKey: string, path: string) {
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    headers: {
      apikey: serviceRoleKey,
      authorization: `Bearer ${serviceRoleKey}`
    }
  });

  const body = await response.json().catch(() => null);

  if (!response.ok || !Array.isArray(body)) {
    return [];
  }

  return body as VoucherRow[];
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: corsHeaders
    });
  }

  if (req.method !== 'GET') {
    return jsonResponse({ code: 'METHOD_NOT_ALLOWED', message: 'Use GET' }, 405);
  }

  const url = new URL(req.url);
  const isAvailableRequest = url.pathname.endsWith('/available');
  const isMyVouchersRequest = url.pathname.endsWith('/my-vouchers');

  if (!isAvailableRequest && !isMyVouchersRequest) {
    return jsonResponse({ code: 'NOT_FOUND', message: 'Endpoint not found' }, 404);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ code: 'SERVER_MISCONFIGURED', message: 'Missing Supabase environment variables' }, 500);
  }

  if (isMyVouchersRequest) {
    const zaloUserId = req.headers.get('x-zalo-user-id') ?? '';

    if (!zaloUserId) {
      return jsonResponse({ code: 'BAD_REQUEST', message: 'Missing x-zalo-user-id header' }, 400);
    }

    const rows = await loadRowsFromPath(
      supabaseUrl,
      serviceRoleKey,
      `user_vouchers?zalo_user_id=eq.${encodeURIComponent(zaloUserId)}&select=*&order=created_at.desc`
    );

    const syncedRows = await syncUsedVoucherStatuses(supabaseUrl, serviceRoleKey, zaloUserId, rows);

    return jsonResponse(syncedRows.map(normalizeVoucher));
  }

  const rows: VoucherRow[] = await loadRowsFromPath(
    supabaseUrl,
    serviceRoleKey,
    `vouchers?select=*&order=created_at.desc`
  );
  const usedUserVoucherRows: VoucherRow[] = await loadRowsFromPath(
    supabaseUrl,
    serviceRoleKey,
    `user_vouchers?status=eq.USED&select=*&order=used_at.desc`
  );
  const usedUserVoucherCodes = [
    ...new Set(usedUserVoucherRows.map(getUpperCode).filter((code) => /^[A-Z0-9]{4,24}$/.test(code)))
  ];

  await markSystemVouchersUsed(supabaseUrl, serviceRoleKey, usedUserVoucherCodes);

  const mergedRows = mergeUsedUserVouchersIntoSystemVouchers(rows, usedUserVoucherRows);

  return jsonResponse(mergedRows.map(normalizeVoucher));
});

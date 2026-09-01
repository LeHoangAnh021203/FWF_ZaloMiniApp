import type {
  ApiError,
  ApiErrorCode,
  AdminCustomer,
  AdminUpsertVouchersRequest,
  AdminUpsertVouchersResponse,
  ClaimVoucherRequest,
  ClaimVoucherResponse,
  GrantSpinTicketRequest,
  GrantSpinTicketResponse,
  SyncFollowStatusRequest,
  SpinReward,
  SpinTicketSummary,
  Voucher
} from 'types';

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';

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

function mapErrorCode(code?: string): ApiErrorCode {
  switch (code) {
    case 'ALREADY_CLAIMED':
      return 'ALREADY_CLAIMED';
    case 'CAMPAIGN_EXPIRED':
      return 'CAMPAIGN_EXPIRED';
    case 'DUPLICATE_VOUCHER':
      return 'DUPLICATE_VOUCHER';
    case 'OUT_OF_STOCK':
      return 'OUT_OF_STOCK';
    case 'OUT_OF_TICKET':
      return 'OUT_OF_TICKET';
    case 'USER_REJECTED_FOLLOW':
      return 'USER_REJECTED_FOLLOW';
    case 'ALREADY_FOLLOWED_OA':
      return 'ALREADY_FOLLOWED_OA';
    default:
      return 'UNKNOWN_ERROR';
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_BASE_URL) {
    throw {
      code: 'UNKNOWN_ERROR',
      message: 'Thiếu cấu hình VITE_API_BASE_URL.'
    } as ApiError;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(SUPABASE_ANON_KEY
          ? {
              apikey: SUPABASE_ANON_KEY,
              authorization: `Bearer ${SUPABASE_ANON_KEY}`
            }
          : {}),
        ...(init?.headers ?? {})
      }
    });
  } catch {
    throw {
      code: 'UNKNOWN_ERROR',
      message: 'Không thể kết nối tới máy chủ.'
    } as ApiError;
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const apiError: ApiError = {
      code: mapErrorCode(data?.code),
      message: data?.message ?? 'Unexpected error'
    };

    throw apiError;
  }

  return data as T;
}

function getSupabaseRestUrl() {
  if (!API_BASE_URL.includes('/functions/v1')) {
    return '';
  }

  return API_BASE_URL.replace('/functions/v1', '/rest/v1');
}

function normalizeAdminCustomer(row: CustomerRow): AdminCustomer {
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

async function getAdminCustomersFromSupabaseRest(): Promise<AdminCustomer[]> {
  const restUrl = getSupabaseRestUrl();

  if (!restUrl || !SUPABASE_ANON_KEY) {
    throw {
      code: 'UNKNOWN_ERROR',
      message: 'Thiếu cấu hình Supabase REST.'
    } as ApiError;
  }

  const headers = {
    apikey: SUPABASE_ANON_KEY,
    authorization: `Bearer ${SUPABASE_ANON_KEY}`
  };
  let response = await fetch(
    `${restUrl}/customers?select=zalo_user_id,id_by_oa,name,avatar,followed_oa,follow_count,unfollow_count,last_followed_at,last_unfollowed_at,created_at,updated_at&order=created_at.desc&limit=200`,
    { method: 'GET', headers }
  );
  if (!response.ok) {
    response = await fetch(
      `${restUrl}/customers?select=zalo_user_id,id_by_oa,name,avatar,followed_oa,created_at,updated_at&order=created_at.desc&limit=200`,
      { method: 'GET', headers }
    );
  }
  const data = await response.json().catch(() => null);

  if (!response.ok || !Array.isArray(data)) {
    throw {
      code: 'UNKNOWN_ERROR',
      message: data?.message ?? 'Không thể tải danh sách khách hàng.'
    } as ApiError;
  }

  return data.filter(isRealCustomerRow).map(normalizeAdminCustomer);
}

export async function claimFollowOAVoucher(
  payload: ClaimVoucherRequest
): Promise<ClaimVoucherResponse> {
  return request<ClaimVoucherResponse>('/vouchers/claim-follow-oa', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function getMyVouchers(zaloUserId: string): Promise<Voucher[]> {
  return request<Voucher[]>('/vouchers/my-vouchers', {
    method: 'GET',
    headers: {
      'x-zalo-user-id': zaloUserId
    }
  });
}

export async function getAvailableVouchers(): Promise<Voucher[]> {
  return request<Voucher[]>('/vouchers/available', {
    method: 'GET'
  });
}

export async function upsertAdminVouchers(
  zaloUserId: string,
  payload: AdminUpsertVouchersRequest
): Promise<AdminUpsertVouchersResponse> {
  return request<AdminUpsertVouchersResponse>('/admin-vouchers', {
    method: 'POST',
    headers: {
      'x-zalo-user-id': zaloUserId
    },
    body: JSON.stringify(payload)
  });
}

export async function getAdminCustomers(zaloUserId: string): Promise<AdminCustomer[]> {
  try {
    return await request<AdminCustomer[]>('/admin-customers', {
      method: 'GET',
      headers: {
        'x-zalo-user-id': zaloUserId
      }
    });
  } catch {
    return getAdminCustomersFromSupabaseRest();
  }
}

export async function syncFollowStatus(payload: SyncFollowStatusRequest): Promise<void> {
  await request('/sync-follow-status', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function grantFollowSpinTicket(
  payload: GrantSpinTicketRequest
): Promise<GrantSpinTicketResponse> {
  return request<GrantSpinTicketResponse>('/grant-spin-ticket', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function getMySpinTickets(zaloUserId: string): Promise<SpinTicketSummary> {
  return request<SpinTicketSummary>('/my-tickets', {
    method: 'GET',
    headers: {
      'x-zalo-user-id': zaloUserId
    }
  });
}

type SpinLuckyWheelOptions = {
  testUnlimited?: boolean;
};

export async function spinLuckyWheel(zaloUserId: string, options: SpinLuckyWheelOptions = {}): Promise<SpinReward> {
  return request<SpinReward>('/spin', {
    method: 'POST',
    headers: {
      'x-zalo-user-id': zaloUserId,
      ...(options.testUnlimited ? { 'x-test-unlimited-spin': '1' } : {})
    }
  });
}

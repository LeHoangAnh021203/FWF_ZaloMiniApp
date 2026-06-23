import type {
  ApiError,
  ApiErrorCode,
  AdminUpsertVouchersRequest,
  AdminUpsertVouchersResponse,
  ClaimVoucherRequest,
  ClaimVoucherResponse,
  GrantSpinTicketRequest,
  GrantSpinTicketResponse,
  SpinReward,
  SpinTicketSummary,
  Voucher
} from 'types';

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';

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

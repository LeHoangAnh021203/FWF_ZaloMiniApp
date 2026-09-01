export type ZaloUser = {
  id: string;
  name: string;
  avatar: string;
  idByOA?: string;
  followedOA?: boolean;
};

export type ClaimVoucherRequest = {
  zaloUserId: string;
  idByOA?: string;
  name?: string;
  avatar?: string;
  followedOA?: boolean;
};

export type GrantSpinTicketRequest = {
  zaloUserId: string;
  idByOA?: string;
  name?: string;
  avatar?: string;
  followedOA?: boolean;
  wasAlreadyFollowedOA?: boolean;
};

export type GrantSpinTicketResponse = {
  ticketId: string;
  totalTickets: number;
  message?: string;
};

export type SpinTicketSummary = {
  availableTickets: number;
  usedTickets: number;
};

export type SpinReward = {
  rewardCode: string;
  rewardName: string;
  rewardValue: string;
  message?: string;
};

export type ClaimVoucherResponse = {
  code: string;
  discount: string;
  expiredDate: string;
  status: 'ACTIVE' | 'USED' | 'EXPIRED';
  message?: string;
};

export type Voucher = {
  id: string;
  code: string;
  discount: string;
  startedDate?: string;
  expiredDate: string;
  status: 'ACTIVE' | 'USED' | 'EXPIRED';
  rewardName?: string;
  remainingQuantity?: number | null;
};

export type AdminCustomer = {
  zaloUserId: string;
  idByOA?: string;
  name: string;
  avatar: string;
  followedOA: boolean;
  followCount: number;
  unfollowCount: number;
  lastFollowedAt?: string;
  lastUnfollowedAt?: string;
  createdAt: string;
  updatedAt: string;
};

export type SyncFollowStatusRequest = {
  zaloUserId: string;
  idByOA?: string;
  name?: string;
  avatar?: string;
  followedOA: boolean;
  source?: string;
};

export type AdminVoucherUpsertItem = {
  codes: string[];
  rewardName: string;
  discount: string;
  startedDate: string;
  expiredDate: string;
  remainingQuantity: number;
};

export type AdminUpsertVouchersRequest =
  | AdminVoucherUpsertItem
  | {
      startedDate?: string;
      expiredDate?: string;
      items: AdminVoucherUpsertItem[];
    };

export type AdminUpsertVouchersResponse = {
  upserted: number;
  codes: string[];
  message?: string;
};

export type ApiErrorCode =
  | 'USER_REJECTED_FOLLOW'
  | 'ALREADY_FOLLOWED_OA'
  | 'ALREADY_CLAIMED'
  | 'CAMPAIGN_EXPIRED'
  | 'DUPLICATE_VOUCHER'
  | 'OUT_OF_STOCK'
  | 'OUT_OF_TICKET'
  | 'UNKNOWN_ERROR';

export type ApiError = {
  code: ApiErrorCode;
  message: string;
};

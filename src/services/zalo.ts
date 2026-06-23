import { followOA, getUserInfo } from 'zmp-sdk/apis';
import type { ZaloUser } from 'types';

const OA_ID = import.meta.env.VITE_ZALO_OA_ID as string | undefined;
const LOCAL_ZALO_USER_ID = import.meta.env.DEV
  ? (import.meta.env.VITE_LOCAL_ZALO_USER_ID as string | undefined)
  : undefined;

type RawUserInfo = {
  userInfo?: {
    id?: string;
    name?: string;
    avatar?: string;
    idByOA?: string;
    followedOA?: boolean;
  };
};

type FetchZaloUserOptions = {
  requestPermission?: boolean;
};

export async function fetchZaloUser(options: FetchZaloUserOptions = {}): Promise<ZaloUser> {
  const res = (await getUserInfo({
    avatarType: 'normal',
    autoRequestPermission: Boolean(options.requestPermission)
  })) as RawUserInfo;

  return {
    id: LOCAL_ZALO_USER_ID || res.userInfo?.id || '',
    name: res.userInfo?.name ?? '',
    avatar: res.userInfo?.avatar ?? '',
    idByOA: res.userInfo?.idByOA,
    followedOA: res.userInfo?.followedOA
  };
}

export async function triggerFollowOA(): Promise<void> {
  if (!OA_ID) {
    throw new Error('Missing VITE_ZALO_OA_ID');
  }

  await followOA({ id: OA_ID });
}

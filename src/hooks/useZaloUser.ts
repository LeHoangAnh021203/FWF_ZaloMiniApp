import { useCallback, useEffect, useState } from 'react';
import { fetchZaloUser } from 'services/zalo';
import type { ZaloUser } from 'types';

type RefreshUserOptions = {
  requestPermission?: boolean;
};

export function useZaloUser() {
  const [user, setUser] = useState<ZaloUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>('');

  const refreshUser = useCallback(async (options: RefreshUserOptions = {}) => {
    setLoading(true);
    setError('');
    try {
      const userInfo = await fetchZaloUser({ requestPermission: options.requestPermission });
      setUser(userInfo);
      return userInfo;
    } catch {
      if (options.requestPermission) {
        setError('Không thể lấy thông tin Zalo user.');
      }
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  return {
    user,
    loading,
    error,
    refreshUser
  };
}

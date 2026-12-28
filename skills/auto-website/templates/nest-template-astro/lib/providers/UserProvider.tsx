'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api, GOOGLE_SESSION_KEY } from '../api';
import { restoreGoogleSession, useGoogleAuthState } from '@/components/auth/google-session';
import { GoogleSignInDialog } from '@/components/auth/google-sign-in-dialog';
import { VoucherToast } from '@/components/ui/voucher-toast';
import { clearUserState, isUserInfoStale, refreshUserInfo, resetUserState, useUserInfo } from './user-store';

const POLL_INTERVAL_MS = 60_000;
const RESTORE_RETRY_MS = 10_000;
const MAX_TIMEOUT_MS = 2_147_000_000;

export function UserProvider({ children }: { children: ReactNode }) {
  const { isLoaded, busy } = useGoogleAuthState();
  const { userInfo } = useUserInfo();
  const userId = userInfo?.uuid;
  const expireAt = isLoaded ? api.auth.readSession()?.expire_at : undefined;
  const [voucher, setVoucher] = useState<{ userId: string; count: number } | null>(null);
  const voucherShownForUser = useRef<string | null>(null);

  useEffect(() => {
    void restoreGoogleSession();
    const syncSession = (event: StorageEvent) => {
      if (event.storageArea !== localStorage || (event.key !== GOOGLE_SESSION_KEY && event.key !== null)) return;
      resetUserState();
      void restoreGoogleSession();
    };
    window.addEventListener('storage', syncSession);
    return () => window.removeEventListener('storage', syncSession);
  }, []);

  useEffect(() => {
    if (!isLoaded || busy) return;

    let expiryTimer: number | undefined;
    if (expireAt) {
      const checkExpiry = () => {
        const remaining = expireAt * 1000 - Date.now();
        if (remaining > 0) {
          expiryTimer = window.setTimeout(checkExpiry, Math.min(remaining, MAX_TIMEOUT_MS));
        } else if (!api.auth.readSession()) {
          clearUserState();
        }
      };
      checkExpiry();
    }

    const refreshIfNeeded = () => {
      if (document.visibilityState !== 'visible' || !isUserInfoStale()) return;
      if (!api.auth.readSession()) {
        resetUserState();
        return;
      }
      void refreshUserInfo().catch(() => {
        // Temporary failures keep the account snapshot until the next refresh.
      });
    };

    const intervalId = window.setInterval(refreshIfNeeded, userId ? POLL_INTERVAL_MS : RESTORE_RETRY_MS);
    document.addEventListener('visibilitychange', refreshIfNeeded);
    window.addEventListener('focus', refreshIfNeeded);
    return () => {
      window.clearTimeout(expiryTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', refreshIfNeeded);
      window.removeEventListener('focus', refreshIfNeeded);
    };
  }, [busy, expireAt, isLoaded, userId]);

  useEffect(() => {
    if (!userInfo || voucherShownForUser.current === userInfo.uuid) return;
    if (userInfo.level <= 0 && userInfo.free_times > 0) {
      voucherShownForUser.current = userInfo.uuid;
      setVoucher({ userId: userInfo.uuid, count: userInfo.free_times });
    }
  }, [userInfo]);

  return (
    <>
      {children}
      <GoogleSignInDialog />
      {voucher && userId === voucher.userId && (
        <VoucherToast count={voucher.count} onClose={() => setVoucher(null)} />
      )}
    </>
  );
}

export { useUserInfo } from './user-store';
export type { UserInfo } from './user-store';

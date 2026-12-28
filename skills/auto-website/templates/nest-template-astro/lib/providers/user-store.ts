import { useSyncExternalStore } from 'react';
import { api, UserInfoUnauthorizedError } from '../api';

export interface UserInfo {
  uuid: string;
  email: string;
  from_login: string;
  nickname: string;
  avatar?: string;
  free_limit: number;
  remaining_limit: number;
  total_limit: number;
  use_limit: number;
  vip_last_time: number;
  level: number;
  created_at: number;
  updated_at: number;
  status: number;
  id: number;
  total_credits: number;
  free_times: number;
}

type UserSnapshot = {
  userInfo: UserInfo | null;
  isLoadingUserInfo: boolean;
  lastFetchedAt: number;
};

const serverSnapshot: UserSnapshot = {
  userInfo: null,
  isLoadingUserInfo: false,
  lastFetchedAt: 0,
};

let snapshot = serverSnapshot;
let inFlight: { id: symbol; token: string; promise: Promise<void> } | null = null;
const listeners = new Set<() => void>();

function emit(next: UserSnapshot) {
  if (snapshot === next) return;
  snapshot = next;
  listeners.forEach((listener) => listener());
}

function normalizeUserInfo(data: UserInfo): UserInfo {
  if (typeof data.uuid !== 'string' || !data.uuid.trim() || typeof data.email !== 'string' || !data.email.trim()) {
    throw new Error('The account service returned incomplete user information.');
  }
  const freeLimit = Number(data.free_limit ?? 0);
  const remainingLimit = Number(data.remaining_limit ?? 0);
  const avatar = typeof data.avatar === 'string' ? data.avatar.trim() : '';
  return {
    ...data,
    nickname: typeof data.nickname === 'string' ? data.nickname : '',
    avatar: avatar.match(/^\[[^\]]+\]\((https?:\/\/[^)]+)\)$/)?.[1] || avatar || undefined,
    free_limit: freeLimit,
    remaining_limit: remainingLimit,
    total_credits: freeLimit + remainingLimit,
    free_times: Number(data.free_times ?? 0),
    level: Number(data.level ?? 0),
  };
}

export function isUserInfoStale(maxAgeMs = 60_000) {
  return !snapshot.lastFetchedAt || Date.now() - snapshot.lastFetchedAt >= maxAgeMs;
}

export function resetUserState() {
  inFlight = null;
  emit(serverSnapshot);
}

export function clearUserState() {
  api.auth.clearTokens();
  resetUserState();
}

export async function refreshUserInfo(options: { force?: boolean; showLoading?: boolean } = {}) {
  const token = api.auth.readSession()?.access_token;
  if (!token) {
    resetUserState();
    return;
  }

  if (inFlight?.token === token) return inFlight.promise;
  if (!options.force && !isUserInfoStale()) return;
  if (options.showLoading && !snapshot.userInfo) {
    emit({ ...snapshot, isLoadingUserInfo: true });
  }

  const id = Symbol();
  const isCurrent = () => inFlight?.id === id && api.auth.readSession()?.access_token === token;
  const promise = Promise.resolve().then(async () => {
    try {
      if (!isCurrent()) return;
      const result = await api.user.getUserInfo();
      if (!isCurrent()) return;
      const userInfo = normalizeUserInfo(result.data);
      emit({ userInfo, isLoadingUserInfo: false, lastFetchedAt: Date.now() });
    } catch (error) {
      if (!isCurrent()) return;
      if (error instanceof UserInfoUnauthorizedError) clearUserState();
      else if (snapshot.isLoadingUserInfo) emit({ ...snapshot, isLoadingUserInfo: false });
      throw error;
    } finally {
      if (inFlight?.id === id) inFlight = null;
    }
  });

  inFlight = { id, token, promise };
  return promise;
}

function forceRefreshUserInfo() {
  return refreshUserInfo({ force: true, showLoading: true });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useUserInfo() {
  const current = useSyncExternalStore(subscribe, () => snapshot, () => serverSnapshot);
  return {
    userInfo: current.userInfo,
    readyUserId: current.userInfo?.uuid ?? null,
    isLoadingUserInfo: current.isLoadingUserInfo,
    refreshUserInfo: forceRefreshUserInfo,
    clearUserState,
  };
}

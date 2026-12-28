import { useMemo } from 'react';
import { useUserInfo } from '@/lib/providers/user-store';
import { useGoogleAuthState } from './google-session';

export interface UserResource {
  id: string;
  firstName: string | null;
  lastName: string | null;
  fullName: string;
  username: string;
  imageUrl?: string;
  primaryEmailAddress: { emailAddress: string };
}

export function useUser() {
  const { userInfo } = useUserInfo();
  const { isLoaded } = useGoogleAuthState();
  const user = useMemo<UserResource | null>(() => {
    if (!userInfo) return null;
    const name = userInfo.nickname.trim() || userInfo.email.split('@')[0] || 'User';
    const [firstName, ...lastName] = name.split(/\s+/);
    return {
      id: userInfo.uuid,
      firstName: firstName || null,
      lastName: lastName.join(' ') || null,
      fullName: name,
      username: name,
      imageUrl: userInfo.avatar,
      primaryEmailAddress: { emailAddress: userInfo.email },
    };
  }, [userInfo]);

  return { user, isLoaded, isSignedIn: user !== null };
}

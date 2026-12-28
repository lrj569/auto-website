'use client';

import { useEffect } from 'react';
import { api } from '@/lib/api';
import { googleClientId, loadGoogleIdentity, useGoogleAuthState } from './google-session';
import { useUser } from './use-user';

export default function GoogleOneTapAuth() {
  const { isLoaded, isSignedIn } = useUser();
  const { open, suppressOneTap } = useGoogleAuthState();

  useEffect(() => {
    if (!googleClientId || !isLoaded || isSignedIn || open || suppressOneTap || api.auth.readSession()) return;
    let active = true;
    let cancel: (() => void) | undefined;
    void loadGoogleIdentity().then((identity) => {
      if (!active || api.auth.readSession()) return;
      identity.prompt();
      cancel = () => identity.cancel();
    }).catch(() => {
      // The manual sign-in button remains available.
    });
    return () => {
      active = false;
      cancel?.();
    };
  }, [isLoaded, isSignedIn, open, suppressOneTap]);

  return null;
}

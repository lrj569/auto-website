'use client';

import { closeSignIn, openAuthView, type AuthView } from './google-session';

const actions = {
  openAuthModal: (view: AuthView | 'verify-email' = 'signin') => openAuthView(view === 'verify-email' ? 'email-code' : view),
  closeAuthModal: closeSignIn,
};

export function useAuthModal() {
  return actions;
}

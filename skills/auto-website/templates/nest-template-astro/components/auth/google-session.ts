import { useSyncExternalStore } from 'react';
import { api, type AuthSession } from '@/lib/api';
import { clearUserState, refreshUserInfo, resetUserState } from '@/lib/providers/user-store';

export const googleClientId = import.meta.env.PUBLIC_GOOGLE_CLIENT_ID?.trim();
export const emailAuthEnabled = import.meta.env.PUBLIC_EMAIL_AUTH_ENABLED === 'true';

const INVITE_KEY = 'pending_ivcode';
export type AuthView = 'signin' | 'email-code' | 'signup' | 'reset-password';

const initialState = { isLoaded: false, open: false, busy: false, error: '', suppressOneTap: false, view: 'signin' as AuthView };
let state = initialState;
let trigger: HTMLElement | null = null;
const listeners = new Set<() => void>();

function update(patch: Partial<typeof initialState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useGoogleAuthState() {
  return useSyncExternalStore(subscribe, () => state, () => initialState);
}

function captureTrigger() {
  trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
}

export function openAuthView(view: AuthView) {
  if (state.busy) return;
  if (!state.open) captureTrigger();
  update({ open: true, error: '', view: emailAuthEnabled ? view : 'signin' });
}

export function switchAuthView(view: AuthView) {
  if (!emailAuthEnabled || !state.open || state.busy) return false;
  update({ view, error: '' });
  return true;
}

export function openSignIn() {
  openAuthView('signin');
}

export function closeSignIn() {
  update({ open: false, error: '' });
}

export function restoreSignInFocus() {
  trigger?.focus();
  trigger = null;
}

function readInviteCode() {
  const query = new URLSearchParams(window.location.search);
  const invite = query.get('i')?.trim() || query.get('ivcode')?.trim() || '';
  try {
    if (invite) localStorage.setItem(INVITE_KEY, invite);
    return invite || localStorage.getItem(INVITE_KEY) || '';
  } catch {
    return invite;
  }
}

export async function restoreGoogleSession() {
  readInviteCode();
  try {
    await refreshUserInfo({ force: true, showLoading: true });
  } catch {
    // The account driver retries valid sessions after temporary failures.
  } finally {
    update({ isLoaded: true });
  }
}

async function signIn(
  request: (inviteCode: string) => Promise<AuthSession>,
  errorMessage: string,
  usesInvite = true,
) {
  if (!state.isLoaded || state.busy) return;
  const previousToken = api.auth.readSession()?.access_token;
  if (!state.open) captureTrigger();
  update({ open: true, busy: true, error: '' });
  try {
    const session = await request(usesInvite ? readInviteCode() : '');
    if (api.auth.readSession()?.access_token !== previousToken) {
      closeSignIn();
      return;
    }
    api.auth.saveSession(session);
    if (usesInvite) {
      try {
        localStorage.removeItem(INVITE_KEY);
      } catch {
        // Referral storage does not affect the session.
      }
    }
    resetUserState();
    await refreshUserInfo({ force: true, showLoading: true });
    closeSignIn();
  } catch {
    if (state.open) update({ error: errorMessage });
  } finally {
    update({ busy: false });
  }
}

export function signInWithPassword(email: string, password: string) {
  return signIn(
    () => api.auth.login(email, password),
    'Couldn’t sign in. Check your email and password, then try again.',
    false,
  );
}

export function signInWithEmailCode(email: string, code: string) {
  return signIn(
    (invite) => api.auth.emailCodeAuth(email, code, invite),
    'Couldn’t sign in. Check the verification code or request a new one.',
  );
}

export function registerWithEmail(email: string, password: string, code: string) {
  return signIn(
    (invite) => api.auth.register(email, password, code, invite),
    'Couldn’t create your account. Check the verification code or try signing in.',
  );
}

async function handleCredential({ credential }: { credential?: string }) {
  if (!credential || !state.isLoaded || state.busy || (state.open && state.view !== 'signin')) return;
  if (!state.open) openSignIn();
  await signIn(
    (invite) => api.auth.googleWebLogin(credential, invite),
    'Unable to sign in with Google. Please try again.',
  );
}

type GoogleIdentity = {
  initialize: (options: { client_id: string; callback: typeof handleCredential; auto_select: boolean }) => void;
  renderButton: (host: HTMLElement, options: { theme: 'outline'; size: 'large'; text: 'continue_with'; width: number; locale: 'en'; shape: 'pill'; logo_alignment: 'center' }) => void;
  prompt: () => void;
  cancel: () => void;
  disableAutoSelect: () => void;
};

function getGoogleIdentity() {
  return (window as Window & { google?: { accounts?: { id?: GoogleIdentity } } }).google?.accounts?.id;
}

let identityPromise: Promise<GoogleIdentity> | undefined;

export function loadGoogleIdentity() {
  const clientId = googleClientId;
  if (!clientId) return Promise.reject(new Error('Google sign-in is not configured.'));
  if (identityPromise) return identityPromise;

  identityPromise = new Promise<GoogleIdentity>((resolve, reject) => {
    function initialize() {
      const identity = getGoogleIdentity();
      if (!identity) {
        reject(new Error('Google sign-in could not be loaded.'));
        return;
      }
      identity.initialize({ client_id: clientId, callback: handleCredential, auto_select: false });
      resolve(identity);
    }

    if (getGoogleIdentity()) {
      initialize();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client?hl=en';
    script.async = true;
    const timeout = window.setTimeout(fail, 15_000);

    function fail() {
      window.clearTimeout(timeout);
      script.remove();
      reject(new Error('Unable to load Google sign-in. Close this dialog and try again.'));
    }

    script.onload = () => {
      window.clearTimeout(timeout);
      try {
        initialize();
      } catch {
        fail();
      }
    };
    script.onerror = fail;
    document.head.append(script);
  }).catch((error) => {
    identityPromise = undefined;
    throw error;
  });
  return identityPromise;
}

export function signOut() {
  clearUserState();
  getGoogleIdentity()?.disableAutoSelect();
  update({ open: false, error: '', suppressOneTap: true });
}

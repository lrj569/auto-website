'use client';

import { useEffect, useId, useRef, useState, type ComponentPropsWithRef, type FormEvent } from 'react';
import { KeyRound, LockKeyhole, Mail, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, normalizeEmail } from '@/lib/api';
import { registerWithEmail, signInWithEmailCode, signInWithPassword, type AuthView } from './google-session';

const RESEND_DELAY_MS = 60_000;

interface EmailAuthFormProps {
  view: AuthView;
  email: string;
  setEmail: (email: string) => void;
  busy: boolean;
  ready: boolean;
  resendTimes: Map<string, number>;
  onPasswordReset: () => void;
}

function AuthInput({ icon: Icon, ...props }: ComponentPropsWithRef<typeof Input> & { icon: LucideIcon }) {
  return (
    <div className="email-auth-input">
      <Icon size={16} aria-hidden="true" />
      <Input {...props} />
    </div>
  );
}

export function EmailAuthForm({ view, email, setEmail, busy, ready, resendTimes, onPasswordReset }: EmailAuthFormProps) {
  const fieldsId = useId();
  const emailInput = useRef<HTMLInputElement>(null);
  const confirmationInput = useRef<HTMLInputElement>(null);
  const action = useRef(false);
  const mounted = useRef(false);
  const [pending, setPending] = useState<'send' | 'reset' | null>(null);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [code, setCode] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const [now, setNow] = useState(Date.now);

  const resetting = view === 'reset-password';
  const signingUp = view === 'signup';
  const needsCode = view !== 'signin';
  const needsPassword = view !== 'email-code';
  const needsConfirmation = signingUp || resetting;
  const purpose = resetting ? 'reset_password' : 'auth';
  const resendKey = `${purpose}:${normalizeEmail(email)}`;
  const remaining = Math.max(0, Math.ceil(((resendTimes.get(resendKey) ?? 0) - now) / 1000));
  const locked = busy || pending !== null;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = window.setTimeout(() => setNow(Date.now()), 1000);
    return () => window.clearTimeout(timer);
  }, [now, remaining]);

  async function sendCode() {
    if (action.current || busy || remaining || !emailInput.current?.reportValidity()) return;
    action.current = true;
    setPending('send');
    setNotice('');
    setError('');
    try {
      await api.auth.sendCode(email, purpose);
      const sentAt = Date.now();
      resendTimes.set(resendKey, sentAt + RESEND_DELAY_MS);
      setNow(sentAt);
      setNotice('If this address can receive a code, check your inbox.');
    } catch {
      setError('Couldn’t send a verification code. Try again in a moment.');
    } finally {
      action.current = false;
      setPending(null);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busy || action.current) return;
    setError('');
    setNotice('');
    if (needsConfirmation && password !== confirmation) {
      setMismatch(true);
      confirmationInput.current?.focus();
      return;
    }

    if (!resetting) {
      if (signingUp) await registerWithEmail(email, password, code);
      else if (view === 'email-code') await signInWithEmailCode(email, code);
      else await signInWithPassword(email, password);
      return;
    }

    action.current = true;
    setPending('reset');
    try {
      await api.auth.resetPassword(email, code, password);
      if (mounted.current) onPasswordReset();
    } catch {
      setError('Couldn’t update your password. Check the verification code or request a new one.');
    } finally {
      action.current = false;
      setPending(null);
    }
  }

  const submitLabel = resetting ? 'Update password' : signingUp ? 'Create account' : 'Sign in';
  const submittingLabel = resetting ? 'Updating password…' : signingUp ? 'Creating account…' : 'Signing in…';

  return (
    <form className="email-auth-form" onSubmit={submit}>
      <div className="email-auth-field">
        <Label htmlFor={fieldsId + '-email'}>Email address</Label>
        <div className="email-auth-email-row">
          <AuthInput
            icon={Mail}
            id={fieldsId + '-email'}
            name="email"
            ref={emailInput}
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
            disabled={locked}
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setNow(Date.now());
              setNotice('');
            }}
          />
          {needsCode && (
            <Button type="button" variant="secondary" onClick={() => void sendCode()} disabled={!ready || locked || remaining > 0}>
              {pending === 'send' ? 'Sending…' : remaining ? `Resend in ${remaining}s` : 'Send code'}
            </Button>
          )}
        </div>
      </div>
      {needsCode && (
        <div className="email-auth-field">
          <Label htmlFor={fieldsId + '-code'}>Verification code</Label>
          <AuthInput
            icon={KeyRound}
            id={fieldsId + '-code'}
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            placeholder="6-digit code"
            required
            disabled={locked}
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
          />
        </div>
      )}
      {needsPassword && (
        <div className="email-auth-field">
          <Label htmlFor={fieldsId + '-password'}>{resetting ? 'New password' : 'Password'}</Label>
          <AuthInput
            icon={LockKeyhole}
            id={fieldsId + '-password'}
            name="password"
            type="password"
            autoComplete={needsConfirmation ? 'new-password' : 'current-password'}
            minLength={needsConfirmation ? 8 : undefined}
            placeholder={needsConfirmation ? 'At least 8 characters' : undefined}
            required
            disabled={locked}
            value={password}
            onChange={(event) => { setPassword(event.target.value); setMismatch(false); }}
          />
        </div>
      )}
      {needsConfirmation && (
        <div className="email-auth-field">
          <Label htmlFor={fieldsId + '-confirm'}>Confirm password</Label>
          <AuthInput
            icon={LockKeyhole}
            id={fieldsId + '-confirm'}
            ref={confirmationInput}
            type="password"
            autoComplete="new-password"
            aria-invalid={mismatch || undefined}
            aria-describedby={mismatch ? fieldsId + '-mismatch' : undefined}
            required
            disabled={locked}
            value={confirmation}
            onChange={(event) => { setConfirmation(event.target.value); setMismatch(false); }}
          />
          {mismatch && <p id={fieldsId + '-mismatch'} className="google-sign-in-error" role="alert">The passwords don’t match.</p>}
        </div>
      )}
      {notice && <p className="google-sign-in-loading" role="status">{notice}</p>}
      {error && <p className="google-sign-in-error" role="alert">{error}</p>}
      {(busy || pending) && (
        <span className="sr-only" role="status">
          {pending === 'send' ? 'Sending verification code…' : submittingLabel}
        </span>
      )}
      <Button type="submit" className="email-auth-submit" disabled={!ready || locked}>
        {busy || pending === 'reset' ? submittingLabel : submitLabel}
      </Button>
    </form>
  );
}

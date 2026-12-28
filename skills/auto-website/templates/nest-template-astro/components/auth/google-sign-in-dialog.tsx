'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, LoaderCircle, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { closeSignIn, emailAuthEnabled, googleClientId, loadGoogleIdentity, restoreSignInFocus, switchAuthView, useGoogleAuthState, type AuthView } from './google-session';
import { useUser } from './use-user';
import { EmailAuthForm } from './email-auth-form';
import './google-sign-in-dialog.css';

function LoadingMessage({ children }: { children: string }) {
  return (
    <p className="google-sign-in-loading" role="status">
      <LoaderCircle size={16} aria-hidden="true" />
      {children}
    </p>
  );
}

function ErrorMessage({ children }: { children: string }) {
  return (
    <p className="google-sign-in-error" role="alert">
      <TriangleAlert size={16} aria-hidden="true" />
      {children}
    </p>
  );
}

function GoogleButton({ focusTitle }: { focusTitle: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    let active = true;
    let observer: ResizeObserver | undefined;

    void loadGoogleIdentity().then((identity) => {
      const element = host.current;
      if (!active || !element) return;
      let renderedWidth = 0;
      const renderButton = () => {
        const width = Math.min(400, Math.floor(Number.parseFloat(getComputedStyle(element).width)));
        if (!width || width === renderedWidth) return;
        try {
          element.replaceChildren();
          identity.renderButton(element, {
            theme: 'outline',
            size: 'large',
            text: 'continue_with',
            locale: 'en',
            shape: 'pill',
            logo_alignment: 'center',
            width,
          });
          renderedWidth = width;
          setStatus('ready');
        } catch {
          observer?.disconnect();
          setStatus('failed');
        }
      };

      observer = new ResizeObserver(renderButton);
      observer.observe(element);
      renderButton();
    }).catch(() => {
      if (active) setStatus('failed');
    });

    return () => {
      active = false;
      observer?.disconnect();
    };
  }, [attempt]);

  const isRetrying = status === 'loading' && attempt > 0;

  return (
    <>
      <div className="google-sign-in-action">
        <div className="google-sign-in-google-button" data-ready={status === 'ready'}>
          <div ref={host} className="google-sign-in-google-renderer" />
        </div>
        {status === 'loading' && !isRetrying && <LoadingMessage>Loading Google sign-in…</LoadingMessage>}
        {(status === 'failed' || isRetrying) && (
          <div role={isRetrying ? 'status' : undefined}>
            <Button
              type="button"
              variant="secondary"
              className="google-sign-in-retry"
              disabled={isRetrying}
              onClick={() => {
                focusTitle();
                setStatus('loading');
                setAttempt((current) => current + 1);
              }}
            >
              {isRetrying ? 'Trying again…' : 'Try again'}
            </Button>
          </div>
        )}
      </div>
      {status === 'failed' && <ErrorMessage>Google sign-in couldn’t load. Check your connection.</ErrorMessage>}
    </>
  );
}

const authViews = {
  signin: { title: 'Sign in to your account', description: 'Continue with Google or sign in with your email.' },
  'email-code': { title: 'Sign in with an email code', description: 'Enter the verification code sent to your email.' },
  signup: { title: 'Create an account', description: 'Verify your email and choose a password.' },
  'reset-password': { title: 'Set a new password', description: 'Verify your email to set a new password.' },
} satisfies Record<AuthView, { title: string; description: string }>;

const previewImages = [
  '/auth/coast-portrait.jpg',
  '/auth/arcade-portrait.webp',
];

function AuthImagePanel() {
  const [current, setCurrent] = useState(0);

  function moveSlide(step: number) {
    setCurrent((index) => (index + step + previewImages.length) % previewImages.length);
  }

  return (
    <aside className="auth-image-panel" aria-label="Image gallery">
      <picture className="auth-image">
        <source media="(min-width: 960px)" srcSet={previewImages[current]} />
        <img
          src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
          alt=""
          decoding="async"
        />
      </picture>
      <div className="auth-image-controls">
        <span className="sr-only" role="status">Image {current + 1} of {previewImages.length}</span>
        <div className="auth-image-pagination" aria-hidden="true">
          {previewImages.map((src, index) => <span key={src} data-current={index === current} />)}
        </div>
        <div className="auth-image-arrows">
          <Button type="button" size="icon" variant="ghost" aria-label="Previous image" onClick={() => moveSlide(-1)}>
            <ChevronLeft size={18} aria-hidden="true" />
          </Button>
          <Button type="button" size="icon" variant="ghost" aria-label="Next image" onClick={() => moveSlide(1)}>
            <ChevronRight size={18} aria-hidden="true" />
          </Button>
        </div>
      </div>
    </aside>
  );
}

function AuthDialogContents({ titleRef }: { titleRef: RefObject<HTMLHeadingElement | null> }) {
  const { isLoaded, busy, error, view } = useGoogleAuthState();
  const [email, setEmail] = useState('');
  const [passwordNotice, setPasswordNotice] = useState(false);
  const resendTimes = useRef(new Map<string, number>());
  const isSignIn = view === 'signin';
  const focusTitle = () => titleRef.current?.focus();

  useEffect(() => {
    titleRef.current?.focus();
  }, [titleRef, view]);

  useEffect(() => {
    if (busy && document.activeElement === document.body) titleRef.current?.focus();
  }, [busy, titleRef]);

  return (
    <div className="auth-form-panel">
      <div className="auth-form-panel-inner">
        <DialogHeader className="google-sign-in-header">
          {emailAuthEnabled && !isSignIn && (
            <Button type="button" variant="link" className="email-auth-back" disabled={busy} onClick={() => switchAuthView('signin')}>
              <ArrowLeft size={16} aria-hidden="true" />
              {view === 'email-code' ? 'Use password instead' : 'Back to sign in'}
            </Button>
          )}
          <DialogTitle ref={titleRef} tabIndex={-1}>{authViews[view].title}</DialogTitle>
          <DialogDescription>
            {emailAuthEnabled ? authViews[view].description : 'Use your Google account to continue.'}
          </DialogDescription>
        </DialogHeader>
        <div className="google-sign-in-body">
          {isSignIn && (
            <>
              {busy ? <div className="google-sign-in-action"><LoadingMessage>Signing in…</LoadingMessage></div>
                : !googleClientId ? (
                  <p className="google-sign-in-loading" role="status">
                    Google sign-in is unavailable.{emailAuthEnabled && ' You can sign in with email.'}
                  </p>
                )
                : !isLoaded ? <div className="google-sign-in-action"><LoadingMessage>Checking your session…</LoadingMessage></div>
                : <GoogleButton focusTitle={focusTitle} />}
              {emailAuthEnabled && googleClientId && <p className="email-auth-divider">Or use email</p>}
            </>
          )}
          {emailAuthEnabled && isSignIn && passwordNotice && (
            <p className="google-sign-in-loading" role="status">Password updated. Sign in with your new password.</p>
          )}
          {error && <ErrorMessage>{error}</ErrorMessage>}
          {emailAuthEnabled && (
            <EmailAuthForm
              key={view}
              view={view}
              email={email}
              setEmail={setEmail}
              busy={busy}
              ready={isLoaded}
              resendTimes={resendTimes.current}
              onPasswordReset={() => {
                if (switchAuthView('signin')) setPasswordNotice(true);
              }}
            />
          )}
          {emailAuthEnabled && isSignIn && (
            <>
              <div className="email-auth-alternatives">
                <Button type="button" variant="link" disabled={busy} onClick={() => switchAuthView('email-code')}>
                  Sign in with email code
                </Button>
                <Button type="button" variant="link" disabled={busy} onClick={() => switchAuthView('reset-password')}>
                  Forgot password?
                </Button>
              </div>
              <p className="email-auth-signup">
                New here?{' '}
                <Button type="button" variant="link" disabled={busy} onClick={() => switchAuthView('signup')}>
                  Create an account
                </Button>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function GoogleSignInDialog() {
  const { open, busy } = useGoogleAuthState();
  const { isSignedIn } = useUser();
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (open && isSignedIn && !busy) closeSignIn();
  }, [busy, isSignedIn, open]);

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) closeSignIn(); }}>
      <DialogContent
        className="google-sign-in-dialog"
        data-email-auth={emailAuthEnabled}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          title.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreSignInFocus();
        }}
      >
        <AuthImagePanel />
        <AuthDialogContents titleRef={title} />
      </DialogContent>
    </Dialog>
  );
}

import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../AppContext.jsx';

export default function Signin() {
  const { signinUser, authError, setAuthError } = useApp();
  const [searchParams] = useSearchParams();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  // ?reason=idle is set by the auto-signout flow so we can explain why
  // the user landed back at the door.
  const signedOutReason = searchParams.get('reason');

  const submit = async (e) => {
    e?.preventDefault?.();
    if (busy) return;
    setBusy(true);
    await signinUser({ identifier, password });
    setBusy(false);
  };

  return (
    // Simple centered sign-in — the colourful brand panel has been
    // removed; the page is now just the form on a clean light backdrop.
    // `min-h-screen` + flex-centring places the form vertically in the
    // viewport regardless of screen size.
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-10 animate-fade-up">
      <section className="w-full max-w-md">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-7">
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900">
              Welcome <span className="text-gradient">back.</span>
            </h1>
            <p className="text-mute mt-2 text-[15px]">
              Sign in to your dashboard.
            </p>
          </div>

          {signedOutReason === 'idle' && (
            <div className="mb-4 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              ⏳ You were signed out after 30 minutes of inactivity. Sign in again to continue.
            </div>
          )}

          <form onSubmit={submit} className="space-y-5">
            <div>
              <label className="field-label">Email or username</label>
              <input
                className="input input-lg"
                placeholder="you@company.com"
                value={identifier}
                onChange={(e) => { setIdentifier(e.target.value); if (authError) setAuthError(''); }}
                autoComplete="username"
                autoFocus
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="field-label !mb-0">Password</label>
                <a
                  href="#"
                  className="text-xs font-medium text-sky-600 hover:text-sky-700 hover:underline"
                  onClick={(e) => e.preventDefault()}
                >
                  Forgot password?
                </a>
              </div>
              <div className="relative">
                <input
                  className="input input-lg pr-12"
                  type={showPwd ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); if (authError) setAuthError(''); }}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-mute hover:text-slate-900 px-2 py-1 rounded"
                >
                  {showPwd ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            {authError && (
              <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5 flex items-start gap-2">
                <span className="text-red-500">⚠</span>
                <span>{authError}</span>
              </div>
            )}

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                className="accent-sky-500 w-4 h-4"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              <span className="text-sm text-slate-700">Keep me signed in</span>
            </label>

            <button type="submit" className="btn-teal w-full py-3.5 text-[15px]" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in →'}
            </button>
          </form>

          <p className="text-center text-xs text-mute mt-8">
            🔒 End-to-end encrypted · sessions expire after 30 days of inactivity
          </p>
          <div className="mt-6 text-center text-[11px] text-mute">
            By signing in you agree to our{' '}
            <Link to="/terms" className="text-sky-600 hover:underline">Terms</Link>{' '}
            and{' '}
            <Link to="/privacy" className="text-sky-600 hover:underline">Privacy Policy</Link>.
          </div>
        </div>
      </section>
    </div>
  );
}

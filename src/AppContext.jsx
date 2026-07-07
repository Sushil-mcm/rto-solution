import { createContext, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, getToken, setToken } from './api.js';

const AppContext = createContext(null);

const emptySignup = () => ({
  plan: null, planAmount: 0, planMin: 0, planRate: 0, planAgents: 0, planLabel: '',
  planCycle: 'monthly',
  number: null, numberPrice: 5, numberLoc: '',
  voice: 'Kore', language: 'en-US',
  agentName: '', greeting: '', prompt: '',
  kbCompany: '', kbFaqs: '',
  meName: '', meCompany: '', meUsername: '', meEmail: '', mePhone: '', mePwd: '',
});

export function AppProvider({ children }) {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [signup, setSignup] = useState(emptySignup);
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Accept an auth token from the URL (?token=…). This is the hand-off
      // pattern external marketing sites use after they complete signup +
      // Razorpay on www.9278.io and redirect the user into the portal:
      //   https://voice.9278.io/dashboard/overview?token=<bearer>
      // We promote it into localStorage and scrub the URL so it never sits
      // in browser history.
      try {
        const url = new URL(window.location.href);
        const urlToken = url.searchParams.get('token');
        if (urlToken) {
          setToken(urlToken);
          url.searchParams.delete('token');
          window.history.replaceState({}, '', url.pathname + (url.search || '') + url.hash);
        }
      } catch { /* non-browser env — ignore */ }

      const t = getToken();
      if (!t) { setBootstrapping(false); return; }
      try {
        const { user } = await api('/api/me');
        if (cancelled) return;
        setCurrentUser(user);
      } catch {
        setToken('');
      } finally {
        if (!cancelled) setBootstrapping(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const updateSignup = (patch) => setSignup((s) => ({ ...s, ...patch }));

  // Used by the Razorpay checkout success handler to put the user straight
  // into a signed-in state after the payment is verified.
  const establishSession = ({ token, user }) => {
    setToken(token);
    setCurrentUser(user);
    setAuthError('');
  };

  const homeFor = (user) => (user?.role === 'admin' ? '/admin' : '/dashboard');

  const signinUser = async ({ identifier, password }) => {
    try {
      const { token, user } = await api('/api/signin', {
        method: 'POST', body: { identifier, password }, auth: false,
      });
      setToken(token);
      setCurrentUser(user);
      setAuthError('');
      // Honor ?next= so route guards round-trip correctly.
      const params = new URLSearchParams(window.location.search);
      const next = params.get('next');
      navigate(next && next.startsWith('/') ? next : homeFor(user), { replace: true });
      return true;
    } catch (e) {
      setAuthError(e.message || 'Sign-in failed');
      return false;
    }
  };

  const signoutUser = async (opts = {}) => {
    try { await api('/api/signout', { method: 'POST' }); } catch {}
    setToken('');
    setCurrentUser(null);
    // Pass `?reason=idle` to the signin form so it can show a friendly
    // banner explaining why the user landed back at the door.
    const target = opts.reason ? `/signin?reason=${encodeURIComponent(opts.reason)}` : '/';
    navigate(target, { replace: true });
  };

  // -------------------------------------------------------------------------
  // Idle auto-signout — 30-minute inactivity timer with a 1-minute warning
  // banner. Activity events (mousemove/keydown/click/touchstart/scroll) push
  // the last-activity timestamp into localStorage so the timer resets
  // ACROSS TABS — if the customer is editing in one tab and idle in
  // another, both stay signed in.
  // -------------------------------------------------------------------------
  const IDLE_LIMIT_MS    = 30 * 60 * 1000;   // sign out after 30 min idle
  const IDLE_WARN_MS     =  1 * 60 * 1000;   // surface warning 1 min before
  const ACTIVITY_KEY     = 'voice9278:lastActivity';
  const [idleWarning, setIdleWarning] = useState(null);  // null | { secondsLeft }

  useEffect(() => {
    if (!currentUser) return;     // only run while signed in
    const bump = () => {
      try { localStorage.setItem(ACTIVITY_KEY, String(Date.now())); } catch {}
      // If the warning is up, dismiss it the moment the user moves.
      setIdleWarning((w) => (w ? null : w));
    };
    bump(); // seed timestamp on mount/sign-in
    const events = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'];
    for (const e of events) window.addEventListener(e, bump, { passive: true });
    // Cross-tab sync: when another tab fires `storage` event with the key,
    // we automatically pick up its new timestamp via the next tick.
    const tick = setInterval(() => {
      let last = 0;
      try { last = Number(localStorage.getItem(ACTIVITY_KEY)) || 0; } catch {}
      const idleMs = Date.now() - last;
      if (idleMs >= IDLE_LIMIT_MS) {
        // Hard sign-out.
        for (const e of events) window.removeEventListener(e, bump);
        clearInterval(tick);
        setIdleWarning(null);
        signoutUser({ reason: 'idle' });
      } else if (idleMs >= IDLE_LIMIT_MS - IDLE_WARN_MS) {
        setIdleWarning({ secondsLeft: Math.max(1, Math.ceil((IDLE_LIMIT_MS - idleMs) / 1000)) });
      } else {
        setIdleWarning(null);
      }
    }, 5000);    // 5-sec resolution — cheap, and warning countdown feels fine
    return () => {
      for (const e of events) window.removeEventListener(e, bump);
      clearInterval(tick);
    };
  }, [currentUser]);   // eslint-disable-line react-hooks/exhaustive-deps

  // Imperative "Keep me signed in" button on the warning modal.
  const extendSession = () => {
    try { localStorage.setItem(ACTIVITY_KEY, String(Date.now())); } catch {}
    setIdleWarning(null);
  };

  const updateCurrentUser = async (patch) => {
    try {
      const { user } = await api('/api/me', { method: 'PATCH', body: patch });
      setCurrentUser(user);
      return true;
    } catch (e) {
      setAuthError(e.message || 'Update failed');
      return false;
    }
  };

  const changePassword = async ({ current, next }) => {
    try {
      await api('/api/me/password', { method: 'POST', body: { current, next } });
      setAuthError('');
      return true;
    } catch (e) {
      setAuthError(e.message || 'Password change failed');
      return false;
    }
  };

  const deleteCurrentAccount = async () => {
    try { await api('/api/twilio/number', { method: 'DELETE' }); } catch {}
    try { await api('/api/me', { method: 'DELETE' }); } catch {}
    setToken('');
    setCurrentUser(null);
    navigate('/', { replace: true });
  };

  return (
    <AppContext.Provider
      value={{
        bootstrapping,
        signup, updateSignup,
        establishSession,
        currentUser,
        signinUser, signoutUser, updateCurrentUser, changePassword, deleteCurrentAccount,
        authError, setAuthError,
        idleWarning, extendSession,
      }}
    >
      {children}

      {/* Idle warning modal — shown for the last 60 s before auto-signout. */}
      {idleWarning && currentUser && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm px-4">
          <div className="w-full max-w-sm rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-500/30 shadow-2xl p-6">
            <div className="flex items-start gap-3">
              <span className="text-3xl shrink-0">⏳</span>
              <div className="flex-1">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Are you still there?
                </h2>
                <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
                  You'll be signed out in{' '}
                  <strong className="text-amber-700 dark:text-amber-400">
                    {Math.floor(idleWarning.secondsLeft / 60)}:{String(idleWarning.secondsLeft % 60).padStart(2, '0')}
                  </strong>{' '}
                  due to inactivity.
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => signoutUser({ reason: 'idle' })}
                className="px-3 py-2 text-sm text-slate-700 dark:text-slate-300 hover:underline"
              >
                Sign out now
              </button>
              <button
                type="button"
                onClick={extendSession}
                className="px-4 py-2 rounded-lg text-white text-sm font-semibold bg-[linear-gradient(135deg,#0ea5e9_0%,#6366f1_55%,#8b5cf6_110%)]"
                autoFocus
              >
                Keep me signed in
              </button>
            </div>
          </div>
        </div>
      )}
    </AppContext.Provider>
  );
}

export const useApp = () => useContext(AppContext);

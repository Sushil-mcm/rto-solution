import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../AppContext.jsx';
import { api } from '../../api.js';
import AddMinutesModal from '../../components/AddMinutesModal.jsx';
// Re-using the modals defined on the Numbers page so the buy/upgrade flows
// behave identically here (single source of truth for the catalog UI).
import { ChangePlanModal, AddNumberModal } from './Numbers.jsx';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

const fmtDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

const fmtDateTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN');
};

// Razorpay loader — shared with Numbers / AddMinutesModal.
let _rzpLoad;
function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (_rzpLoad) return _rzpLoad;
  _rzpLoad = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.async = true;
    s.onload = () => resolve(window.Razorpay);
    s.onerror = () => reject(new Error('Could not load Razorpay'));
    document.head.appendChild(s);
  });
  return _rzpLoad;
}

// Per-plan-tier pill colour for the "Starter / Growth / Scale" tag.
const planTagClass = (id) => {
  const key = String(id || 'starter').toLowerCase();
  if (key === 'scale')  return 'bg-amber-500/20 text-amber-700';
  if (key === 'growth') return 'bg-teal-500/20 text-teal-700';
  return 'bg-slate-200 text-slate-700';
};

// Brand gradient — same sky → indigo → violet as `.btn-teal`. Used on tab
// pills, plan-card headers, and the wallet sidebar so the page reads as
// one continuous brand.
const BRAND_GRADIENT = 'bg-[linear-gradient(135deg,#0ea5e9_0%,#6366f1_55%,#8b5cf6_110%)]';

const TABS = [
  { id: 'my-plans',     label: 'My Plans' },
  { id: 'plans',        label: 'Plans' },
  { id: 'wallet',       label: 'Wallet' },
  { id: 'autorecharge', label: 'Auto-recharge' },
];

export default function Billing() {
  const { currentUser } = useApp();
  const [tab, setTab] = useState('my-plans');

  const [stats, setStats] = useState(null);
  const [statsErr, setStatsErr] = useState('');
  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [packs, setPacks] = useState([]);
  const [numbers, setNumbers] = useState([]);
  const [calls, setCalls] = useState([]);
  // null = haven't fetched yet (show real "Loading…"), [] = fetched-but-empty.
  const [plans, setPlans] = useState(null);
  const [err, setErr] = useState('');

  // Modal state shared across tabs.
  const [topUpFor, setTopUpFor] = useState(null);
  const [topUpGeneric, setTopUpGeneric] = useState(false);   // wallet "+ Add funds" (no specific DID)
  const [changePlanFor, setChangePlanFor] = useState(null);
  const [restartPlanFor, setRestartPlanFor] = useState(null);
  const [showAddPlan, setShowAddPlan] = useState(false);     // "+ Add plan / number" modal
  // When the customer clicks "Pick this plan" on the Plans catalog and they
  // own 2+ DIDs, we first need them to pick WHICH number to upgrade. Holds
  // the target plan id while that picker is open.
  const [pickNumberForPlan, setPickNumberForPlan] = useState(null);

  const mountedRef = useRef(true);
  useEffect(() => () => { mountedRef.current = false; }, []);

  const load = async () => {
    setErr('');
    try {
      // FAST bucket — DB-only / cached endpoints that respond in <100ms.
      // We render plans, wallet, numbers as soon as these arrive; the slow
      // MCP-backed calls fan out in parallel and fill in over the next
      // few seconds without blocking the page.
      const [w, nums, plansRes] = await Promise.all([
        api('/api/wallet'),
        api('/api/numbers').catch(() => ({ numbers: [] })),
        api('/api/plans').catch(() => ({ plans: [] })),
      ]);
      if (!mountedRef.current) return;
      setWallet(w.wallet);
      setTransactions(w.transactions);
      setPacks(w.packs);
      setNumbers(nums.numbers || []);
      setPlans((plansRes.plans || []).slice().sort((a, b) => (a.amount || 0) - (b.amount || 0)));

      // SLOW bucket — MCP-backed endpoints. Fired in parallel AFTER the
      // page has rendered with the fast bucket data, so plans / wallet /
      // numbers are already on screen while these are still loading.
      api('/api/twilio/stats')
        .then((s) => mountedRef.current && setStats(s))
        .catch((e) => mountedRef.current && setStatsErr(e.message));
      api('/api/twilio/calls?limit=500')
        .then((c) => mountedRef.current && setCalls(c.calls || []))
        .catch(() => mountedRef.current && setCalls([]));
    } catch (e) {
      setErr(e.message);
    }
  };

  useEffect(() => { load(); }, []);  // eslint-disable-line react-hooks/exhaustive-deps

  if (!currentUser) return null;

  // === Per-DID minutes-used aggregation ====================================
  const digitsOnly = (s) => String(s || '').replace(/\D+/g, '');
  const stripSip = (s) => {
    if (!s) return '';
    const m = String(s).match(/sip:([^@;]+)/);
    return m ? m[1] : s;
  };
  const usedMinutesForDid = (didValue) => {
    const did = digitsOnly(didValue);
    if (!did) return 0;
    let totalSec = 0;
    for (const c of calls) {
      const to = digitsOnly(stripSip(c.to));
      const from = digitsOnly(stripSip(c.from));
      if (to === did || from === did || to.endsWith(did) || from.endsWith(did)) {
        const completed = c.status === 'completed' || c.status === 'in-progress';
        if (completed) totalSec += Number(c.duration) || 0;
      }
    }
    return totalSec / 60;
  };

  return (
    <div>
      {/* ===== HEADER ====================================================== */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Billing &amp; Plans</h1>
          <p className="text-sm text-mute mt-1">
            9278.io Voice AI · operated by <strong>Swadesh Mobile</strong> · India <span className="text-mute">IN</span>{' '}
            — plans per number, instant upgrades, shared wallet.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn-ghost text-sm" onClick={() => setTab('wallet')}>
            ⬇ Invoices
          </button>
          <button
            onClick={() => setShowAddPlan(true)}
            className={`px-4 py-2 rounded-lg text-white text-sm font-semibold ${BRAND_GRADIENT}`}
          >
            + Add plan / number
          </button>
        </div>
      </div>

      {/* ===== TABS ======================================================== */}
      <div className="mt-6 border-b border-slate-200 flex items-center gap-1 overflow-x-auto">
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 sm:px-4 py-2 text-sm font-semibold whitespace-nowrap border-b-2 transition ${
                active
                  ? 'border-sky-500 text-sky-600'
                  : 'border-transparent text-mute hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {statsErr && <div className="mt-3 text-xs text-amber-700">⚠ Live usage unavailable: {statsErr}</div>}
      {err && <div className="mt-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{err}</div>}

      {/* ===== TAB CONTENT =================================================== */}
      {tab === 'my-plans' && (
        <MyPlansTab
          numbers={numbers}
          wallet={wallet}
          usedMinutesForDid={usedMinutesForDid}
          onAddFunds={() => setTopUpGeneric(true)}
          onChangePlan={setChangePlanFor}
          onRestartPlan={setRestartPlanFor}
          onTopUpForNumber={setTopUpFor}
          onGoAutorecharge={() => setTab('autorecharge')}
          onAddPlan={() => setShowAddPlan(true)}
        />
      )}
      {tab === 'plans' && (
        <PlansTab
          plans={plans}
          numbers={numbers}
          onPickPlan={(planId) => {
            // 0 DIDs → buy a brand-new plan + DID
            if (numbers.length === 0) return setShowAddPlan(true);
            // 1 DID → upgrade it directly, pre-selecting the catalog plan
            if (numbers.length === 1) return setChangePlanFor({ number: numbers[0], defaultPlanId: planId });
            // 2+ DIDs → ask which number to upgrade first
            setPickNumberForPlan(planId);
          }}
        />
      )}
      {tab === 'wallet' && (
        <WalletTab
          wallet={wallet}
          transactions={transactions}
          packs={packs}
          currentUser={currentUser}
          onSaved={load}
        />
      )}
      {tab === 'autorecharge' && (
        <AutoRechargeTab
          numbers={numbers}
          wallet={wallet}
          currentUser={currentUser}
          onSaved={load}
          onGoWallet={() => setTab('wallet')}
        />
      )}

      {/* ===== MODALS ====================================================== */}
      {topUpFor && (
        <AddMinutesModal
          number={topUpFor}
          packs={packs}
          currentUser={currentUser}
          onClose={() => setTopUpFor(null)}
          onSuccess={() => { load(); }}
        />
      )}
      {topUpGeneric && (
        <AddMinutesModal
          number={numbers[0] || null}        // tag the topup with the primary DID for the ledger
          packs={packs}
          currentUser={currentUser}
          onClose={() => setTopUpGeneric(false)}
          onSuccess={() => { load(); }}
        />
      )}
      {restartPlanFor && (
        <RestartPlanModal
          number={restartPlanFor}
          currentUser={currentUser}
          onClose={() => setRestartPlanFor(null)}
          onApplied={async () => { setRestartPlanFor(null); await load(); }}
        />
      )}
      {changePlanFor && (
        <ChangePlanModal
          // changePlanFor can be either the bare number row (when opened from
          // the per-DID "Change plan" button) or an object { number, defaultPlanId }
          // (when opened from the Plans catalog with a target tier).
          number={changePlanFor.number || changePlanFor}
          defaultPlanId={changePlanFor.defaultPlanId}
          currentUser={currentUser}
          onClose={() => setChangePlanFor(null)}
          onApplied={async () => { setChangePlanFor(null); await load(); }}
        />
      )}
      {pickNumberForPlan && (
        <PickNumberToUpgradeModal
          numbers={numbers}
          targetPlanId={pickNumberForPlan}
          onClose={() => setPickNumberForPlan(null)}
          onPicked={(n) => {
            setPickNumberForPlan(null);
            setChangePlanFor({ number: n, defaultPlanId: pickNumberForPlan });
          }}
        />
      )}
      {showAddPlan && (
        <AddNumberModal
          currentUser={currentUser}
          onClose={() => setShowAddPlan(false)}
          onAdded={async () => { setShowAddPlan(false); await load(); }}
        />
      )}
    </div>
  );
}

// =============================================================================
// MyPlansTab — left: shared-wallet card + "how it works"; right: per-DID
// cards with progress bars, status pills, and 4 action buttons each.
// =============================================================================
function MyPlansTab({
  numbers, wallet, usedMinutesForDid,
  onAddFunds, onChangePlan, onRestartPlan, onTopUpForNumber, onGoAutorecharge, onAddPlan,
}) {
  const walletBalance = wallet?.walletUsd ?? 0;

  return (
    <div className="mt-6 grid lg:grid-cols-[260px_1fr] gap-6">
      {/* ====== Left sidebar ====== */}
      <div className="space-y-4">
        {/* Shared Wallet Balance */}
        <div className={`rounded-2xl p-5 text-white shadow-lg ${BRAND_GRADIENT}`}>
          <div className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5 opacity-90">
            <span>👛</span>SHARED WALLET BALANCE
          </div>
          <div className="mt-2 text-4xl font-extrabold tracking-tight">
            {inr(walletBalance)}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              onClick={onAddFunds}
              className="px-3 py-1.5 rounded-lg bg-white text-slate-900 text-xs font-semibold hover:bg-white/90 transition shadow-sm"
            >
              + Add funds
            </button>
            <button
              onClick={onGoAutorecharge}
              className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition border border-white/30"
            >
              Auto-recharge
            </button>
          </div>
        </div>

      </div>

      {/* ====== Active plans ====== */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold text-slate-900">Active plans</h2>
          <button
            onClick={onAddPlan}
            className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-900 text-xs font-semibold hover:bg-slate-50"
          >
            + Add plan / number
          </button>
        </div>

        {numbers.length === 0 && (
          <div className="form-card text-center text-mute">
            You don't have any plans yet. Click <strong>+ Add plan / number</strong> above.
          </div>
        )}

        <div className="space-y-4">
          {numbers.map((n) => (
            <ActivePlanCard
              key={n.id}
              number={n}
              walletBalance={walletBalance}
              // Prefer the server's cycle-scoped counter — it filters calls
              // to those STARTED AFTER last_rented_at, so a plan renewal
              // resets this to 0 automatically. Falling back to the
              // client-side sum only if the server field is missing (e.g.
              // MCP unavailable) is intentional — better an inflated
              // number than a blank card.
              usedMinutes={
                Number.isFinite(n.minutesUsedCycle)
                  ? Number(n.minutesUsedCycle)
                  : usedMinutesForDid(n.value)
              }
              onChangePlan={() => onChangePlan(n)}
              onRestartPlan={() => onRestartPlan(n)}
              onTopUp={() => onTopUpForNumber(n)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// ActivePlanCard — a single per-DID card with gradient header, label pill,
// status pill, phone number, minutes progress bar, dates, and action buttons.
// =============================================================================
function ActivePlanCard({ number: n, walletBalance, usedMinutes, onChangePlan, onRestartPlan, onTopUp }) {
  const planMin = Number(n.plan?.min) || 0;
  // Wallet rate for THIS number = the rate from THIS number's plan tier.
  // (Starter ₹12/min, Growth ₹11/min, Scale ₹10/min — never a flat ₹4.)
  const planRate = Number(n.plan?.rate) || 0;
  const used    = usedMinutes;
  const leftInPlan = Math.max(0, planMin - used);
  const overflow   = Math.max(0, used - planMin);
  const overflowCost = overflow * planRate;
  const planExhausted = used >= planMin && planMin > 0;

  // Progress bar — fills with brand gradient while in-plan, switches to a
  // red-orange gradient once minutes overflow onto the wallet.
  const pct = planMin > 0 ? Math.min(100, (used / planMin) * 100) : 0;
  const barClass = planExhausted
    ? 'bg-gradient-to-r from-amber-500 to-red-500'
    : BRAND_GRADIENT;

  const renews = n.nextRentalAt ? new Date(n.nextRentalAt) : null;
  const daysLeft = renews ? Math.ceil((renews.getTime() - Date.now()) / 86400000) : null;
  const isPrimary = !!n.isPrimary;
  // Expired = renewal anchor is in the past. Draws the card in red and
  // pushes a big "Renew plan" CTA — matches the customer's expectation
  // that an expired line be visually alarming and offer a fast recovery
  // path. Note this is distinct from `planExhausted` (minutes eaten but
  // still inside the paid cycle) — an expired plan can be full of unused
  // minutes and still needs renewal.
  //
  // isSuspended is set by the server's hourly expiry sweep once the
  // dispatch rule has actually been detached from the agent — so once
  // this is true, calls to the number are silently dropped by LiveKit
  // until the customer renews. We show a stronger warning in this case.
  const isExpired   = daysLeft != null && daysLeft < 0;
  const isSuspended = !!n.suspendedAt;
  const daysOverdue = isExpired ? Math.abs(daysLeft) : 0;
  const RED_GRADIENT   = 'bg-[linear-gradient(135deg,#ef4444_0%,#dc2626_55%,#991b1b_110%)]';
  const headerGradient = isExpired ? RED_GRADIENT : BRAND_GRADIENT;

  return (
    <div className={`rounded-2xl border overflow-hidden shadow-sm ${
      isExpired
        ? 'border-red-300 bg-red-50/40 ring-2 ring-red-100'
        : 'border-slate-200 bg-white'
    }`}>
      {/* ===== Header band =================================================
          Same convention as /dashboard/numbers — the BIG line is the
          customer's label for this DID ("Sovansca", "Telugu Infobip"), so
          each card is identifiable at a glance. The plan tier moves into
          the second line, right after the phone number, so the customer
          sees "+91… · Starter plan · ₹2,999/mo" together.
          When the plan is EXPIRED the whole gradient flips to red so it's
          alarming at a glance across a busy list of cards. */}
      <div className={`${headerGradient} px-5 py-3 flex items-center justify-between gap-3 flex-wrap`}>
        <div className="text-white min-w-0">
          <div className="text-base sm:text-lg font-bold truncate">
            ⭐ {(n.label && n.label.trim()) || n.value}
          </div>
          <div className="text-xs sm:text-sm mt-0.5 opacity-95 flex items-center gap-2 flex-wrap">
            <span className="font-mono">{n.value}</span>
            <span className="opacity-70">·</span>
            <span>{n.plan?.label || 'Starter'} plan</span>
            <span className="opacity-70">·</span>
            <span>{inr(n.plan?.amount || 0)}/mo</span>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {isExpired ? (
            <span className="px-2.5 py-1 rounded-full bg-white text-red-700 text-xs font-bold uppercase tracking-wider">
              ⚠ Expired
            </span>
          ) : planExhausted ? (
            <span className="px-2.5 py-1 rounded-full bg-amber-300 text-amber-900 text-xs font-semibold">
              On wallet ₹{planRate}/min
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-full bg-green-400 text-emerald-900 text-xs font-semibold">
              ● Live
            </span>
          )}
        </div>
      </div>

      {/* ===== Body ===== */}
      <div className="p-5">
        {/* Expired banner — strongest possible pointer to the fix.
            The "suspended" state (server actually detached the agent) is
            worded as a factual "not connecting" instead of a "won't" —
            once suspended the block is real, not a warning. */}
        {isExpired && (
          <div className="mb-4 rounded-lg border-2 border-red-300 bg-red-50 p-3 flex items-start gap-3">
            <span className="text-2xl leading-none">⚠️</span>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-red-800">
                {isSuspended
                  ? `Plan lapsed — inbound is OFF on ${n.value}`
                  : `Plan expired ${daysOverdue} day${daysOverdue === 1 ? '' : 's'} ago`}
              </div>
              <div className="mt-0.5 text-xs text-red-700 leading-snug">
                {isSuspended
                  ? <>The dispatch rule for this number has been detached from your agent, so incoming calls are not being answered. Renew to bring the line back online (usually within a minute).</>
                  : <>Calls to {n.value} won't connect until you renew. Renewing gives you back the full {planMin} minutes and a fresh 30-day cycle.</>}
              </div>
              <button
                onClick={onRestartPlan}
                className="mt-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-sm animate-pulse"
              >
                🔄 Renew plan now
              </button>
            </div>
          </div>
        )}

        {/* Minutes progress */}
        <div className="flex items-end justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <span>📞</span> AI voice minutes
          </div>
          <div className="text-sm font-bold text-slate-900">
            {used.toFixed(0)} <span className="text-mute font-normal">of {planMin}</span>
            {overflow > 0 && (
              <span className="text-amber-600 font-semibold"> (+{overflow.toFixed(0)} on wallet)</span>
            )}
          </div>
        </div>
        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
          <div className={`h-full ${barClass} transition-all`} style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-2 text-xs text-mute">
          {planExhausted
            ? `0 min left in plan · resets ${fmtDate(n.nextRentalAt)}`
            : `${leftInPlan.toFixed(0)} min left in plan · resets ${fmtDate(n.nextRentalAt)}`
          }
        </div>

        {/* Overflow warning */}
        {overflow > 0 && (
          <div className="mt-3 text-xs text-amber-700">
            Plan minutes used up — extra {overflow.toFixed(0)} min billed from wallet ({inr(overflowCost)}).
            <strong className="text-amber-800"> Restart plan to reset</strong>, or it resets on renewal.
          </div>
        )}

        {/* Dates */}
        <div className="mt-4 flex items-center gap-4 flex-wrap text-xs text-mute">
          <div className="flex items-center gap-1.5">
            <span>📅</span>
            Activated <span className="text-slate-900 font-semibold">{fmtDate(n.activatedAt)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span>🔁</span>
            {isExpired ? 'Expired' : 'Renews'}{' '}
            <span className={`font-semibold ${isExpired ? 'text-red-700' : 'text-slate-900'}`}>
              {fmtDate(n.nextRentalAt)}
            </span>
            {daysLeft != null && !isExpired && (
              <span className="text-mute">({daysLeft}d left)</span>
            )}
            {isExpired && (
              <span className="text-red-700 font-semibold">({daysOverdue}d overdue)</span>
            )}
          </div>
        </div>

        {/* Action buttons */}
        {/* Add-wallet-funds is gated by billing cycle AND exhaustion:
              - Yearly plan + minutes remaining → button visible
              - Yearly plan + EXHAUSTED → button hidden; show "Restart plan
                to continue" amber notice (matches the back-end block)
              - Monthly plan → button always hidden; customer must Restart */}
        {(() => {
          const isYearly = n.planCycle === 'yearly';
          const exhausted = !!n.exhausted;
          return (
            <div className="mt-4 flex items-center gap-2 flex-wrap">
              <button
                onClick={onChangePlan}
                className={`px-4 py-1.5 rounded-lg text-white text-xs font-semibold ${BRAND_GRADIENT}`}
              >
                Change plan
              </button>
              <button
                onClick={onRestartPlan}
                className={exhausted
                  ? `px-4 py-1.5 rounded-lg text-white text-xs font-semibold ${BRAND_GRADIENT} animate-pulse`
                  : 'btn-ghost text-xs'}
              >
                {exhausted ? '🔄 Restart plan to continue' : 'Restart plan'}
              </button>
              <Link to={`/dashboard/kb?n=${n.id}`} className="btn-ghost text-xs">Edit agent</Link>
              {isPrimary && (
                <span className="text-xs text-mute ml-1">Primary — cannot release</span>
              )}
              {exhausted ? (
                <span
                  className="text-[11px] text-amber-700 ml-auto"
                  title="Plan minutes are exhausted. Restart the plan to continue receiving calls — wallet top-ups are disabled until then."
                >
                  ⚠ Plan minutes exhausted
                </span>
              ) : isYearly ? (
                <button onClick={onTopUp} className="btn-ghost text-xs ml-auto">+ Add wallet funds</button>
              ) : (
                <span
                  className="text-[11px] text-mute ml-auto"
                  title="Wallet top-ups are available on yearly plans. Restart the plan to refresh your minutes."
                >
                  💡 Monthly plan — restart to refresh minutes
                </span>
              )}
            </div>
          );
        })()}
      </div>
    </div>
  );
}

// =============================================================================
// PlansTab — catalog of all available plans, marketing-style.
// =============================================================================
function PlansTab({ plans, numbers, onPickPlan }) {
  const ownedPlanIds = new Set(numbers.map((n) => n.plan?.id).filter(Boolean));
  // Distinguish null (still loading) from [] (loaded but empty) so the
  // message reflects what's actually happening.
  const list = Array.isArray(plans) ? plans : [];
  const isLoading = plans === null;
  return (
    <div className="mt-6">
      <h2 className="text-lg font-semibold text-slate-900 mb-1">Available plans</h2>
      <p className="text-sm text-mute mb-4">
        Each plan provisions one phone number, includes voice minutes, and bills on its own 30-day cycle.
      </p>
      <div className="grid md:grid-cols-3 gap-4">
        {isLoading && <div className="text-mute md:col-span-3">Loading plans…</div>}
        {!isLoading && list.length === 0 && (
          <div className="text-mute md:col-span-3">No plans available right now.</div>
        )}
        {list.map((p) => {
          const owned = ownedPlanIds.has(p.id);
          const isFeatured = p.id === 'growth';
          return (
            <div
              key={p.id}
              className={`relative rounded-xl border-2 bg-white p-5 flex flex-col h-full ${
                isFeatured ? 'border-sky-400 ring-4 ring-sky-100 shadow-lg' : 'border-slate-200'
              }`}
            >
              {isFeatured && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold uppercase tracking-wider">
                  Most popular
                </span>
              )}
              {owned && (
                <span className="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-teal-100 text-teal-700 text-[10px] font-bold uppercase tracking-wider">
                  Already on it
                </span>
              )}
              <div className="text-lg font-extrabold text-slate-900">{p.label}</div>
              {p.sub && <div className="text-xs text-mute mt-0.5">{p.sub}</div>}
              <div className="mt-3 flex items-end gap-1">
                <span className="text-3xl font-extrabold text-slate-900">{inr(p.amount)}</span>
                <span className="text-xs text-mute pb-1">/mo</span>
              </div>
              <div className="text-[11px] text-mute mt-1">
                {p.min} included min · ₹{p.rate}/min eff. · {p.agents >= 999 ? 'Unlimited agents' : `${p.agents} agents`}
              </div>
              <ul className="mt-4 space-y-1.5 text-xs text-slate-700 flex-1">
                {(p.perks || []).map((perk, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="shrink-0 mt-0.5 w-3.5 h-3.5 rounded-full bg-teal-100 text-teal-600 flex items-center justify-center text-[9px] font-bold">✓</span>
                    <span>{perk}</span>
                  </li>
                ))}
              </ul>
              {/* CTA is hidden entirely for tiers the customer already owns
                  — the "Already on it" pill in the top-right already conveys
                  the status; a button would just invite a duplicate purchase. */}
              {!owned && (
                <button
                  onClick={() => onPickPlan(p.id)}
                  className={`mt-4 px-3 py-2 rounded-lg text-sm font-semibold ${
                    isFeatured ? `text-white ${BRAND_GRADIENT}` : 'border border-slate-200 text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  {numbers.length > 0 ? 'Upgrade to this plan' : 'Pick this plan'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// =============================================================================
// WalletTab — wallet balance, top-up packs, full transaction history.
// =============================================================================
function WalletTab({ wallet, transactions, packs, currentUser, onSaved }) {
  const balance = wallet?.walletUsd ?? 0;
  // No flat wallet rate is displayed — when wallet covers a call, the
  // billing rate is whichever plan that DID sits on (₹12 / ₹11 / ₹10).
  // We treat the wallet as a money bucket, not a minute bucket.
  const paymentMethod = wallet?.paymentMethod || null;

  // Pack picker state — defaults to the ₹1,000 "Best value" pack.
  const defaultPackId = packs?.find((p) => p.amount === 1000)?.id || packs?.[1]?.id || packs?.[0]?.id;
  const [selectedPackId, setSelectedPackId] = useState(defaultPackId);
  const [customAmount, setCustomAmount]     = useState('');
  const [topUpBusy, setTopUpBusy]           = useState(false);
  const [topUpErr, setTopUpErr]             = useState('');

  // Save-card flow
  const [saveCardBusy, setSaveCardBusy] = useState(false);
  const [saveCardErr, setSaveCardErr]   = useState('');

  useEffect(() => {
    if (!selectedPackId && defaultPackId) setSelectedPackId(defaultPackId);
  }, [defaultPackId, selectedPackId]);

  // Warm up the Razorpay SDK the moment the Wallet tab renders — the
  // <script> download is ~100ms but AWAITING it after the click adds that
  // to perceived latency. Firing it on mount makes the SDK ready by the
  // time the customer picks a pack, so `await loadRazorpay()` resolves
  // instantly during the actual top-up flow.
  useEffect(() => {
    loadRazorpay().catch(() => { /* modal open will retry on click */ });
  }, []);

  const pickedPack = packs?.find((p) => p.id === selectedPackId) || null;
  const customAmountInt = Math.max(0, Math.floor(Number(customAmount) || 0));
  const finalAmount = customAmountInt > 0 ? customAmountInt : (pickedPack?.amount || 0);

  const addFunds = async () => {
    if (!finalAmount) return;
    setTopUpBusy(true); setTopUpErr('');
    try {
      // Fire the SDK load AND the order create in parallel. The SDK is
      // already preloaded on mount, so loadRazorpay() usually resolves
      // instantly — but if the mount-time preload failed (offline, adblock)
      // this retries. Order-create no longer waits for the SDK.
      const body = customAmountInt > 0
        ? { customAmount: customAmountInt }
        : { pack: selectedPackId };
      const [ , order] = await Promise.all([
        loadRazorpay(),
        api('/api/razorpay/order/topup', { method: 'POST', body }),
      ]);
      const rzp = new window.Razorpay({
        key: order.keyId, order_id: order.orderId, amount: order.amount,
        currency: order.currency || 'INR',
        name: '9278.io',
        description: `Wallet top-up · ${inr(finalAmount)}`,
        image: '/favicon.png',
        prefill: order.prefill,
        theme: { color: '#0ea5e9' },
        notes: { user_id: String(currentUser?.id || ''), pack_id: selectedPackId },
        handler: async (resp) => {
          try {
            const verify = await api('/api/razorpay/verify/topup', {
              method: 'POST',
              body: {
                razorpay_order_id:   resp.razorpay_order_id,
                razorpay_payment_id: resp.razorpay_payment_id,
                razorpay_signature:  resp.razorpay_signature,
                packId: selectedPackId,
              },
            });
            if (verify?.ok) await onSaved?.();
            else throw new Error('Top-up verification failed');
          } catch (e) {
            setTopUpErr(e.message);
          } finally {
            setTopUpBusy(false);
          }
        },
        modal: { ondismiss: () => setTopUpBusy(false), escape: true, animation: true },
      });
      rzp.on('payment.failed', (r) => { setTopUpErr(r?.error?.description || 'Payment failed'); setTopUpBusy(false); });
      rzp.open();
    } catch (e) {
      setTopUpErr(e.message);
      setTopUpBusy(false);
    }
  };

  const saveCard = async () => {
    setSaveCardBusy(true); setSaveCardErr('');
    try {
      await loadRazorpay();
      const order = await api('/api/razorpay/order/save-card', { method: 'POST' });
      const rzp = new window.Razorpay({
        key: order.keyId, order_id: order.orderId, amount: order.amount,
        currency: order.currency || 'INR',
        name: '9278.io',
        description: 'Save card for wallet auto-recharge',
        image: '/favicon.png',
        prefill: order.prefill,
        theme: { color: '#0ea5e9' },
        customer_id: order.customerId,
        save: 1,                          // ← THIS is what tells Razorpay to tokenise the card
        recurring: 1,                     // ← marks the token for future recurring use
        notes: { user_id: String(currentUser?.id || ''), kind: 'save-card' },
        handler: async (resp) => {
          try {
            const verify = await api('/api/razorpay/verify/save-card', {
              method: 'POST',
              body: {
                razorpay_order_id:   resp.razorpay_order_id,
                razorpay_payment_id: resp.razorpay_payment_id,
                razorpay_signature:  resp.razorpay_signature,
              },
            });
            if (verify?.ok) await onSaved?.();
            else throw new Error('Card verification failed');
          } catch (e) {
            setSaveCardErr(e.message);
          } finally {
            setSaveCardBusy(false);
          }
        },
        modal: { ondismiss: () => setSaveCardBusy(false), escape: true, animation: true },
      });
      rzp.on('payment.failed', (r) => { setSaveCardErr(r?.error?.description || 'Card save failed'); setSaveCardBusy(false); });
      rzp.open();
    } catch (e) {
      setSaveCardErr(e.message);
      setSaveCardBusy(false);
    }
  };

  const removeCard = async () => {
    if (!confirm('Remove the saved card? You\'ll need to add it again before auto-recharge can run.')) return;
    try {
      await api('/api/payment-method', { method: 'DELETE' });
      await onSaved?.();
    } catch (e) {
      setSaveCardErr(e.message);
    }
  };

  return (
    <div className="mt-6 grid lg:grid-cols-2 gap-5">
      {/* ====== Left column: Current Balance + Add funds ====== */}
      <div className="space-y-5">
        {/* Current Balance card */}
        <div className={`rounded-2xl p-6 text-white shadow-lg ${BRAND_GRADIENT}`}>
          <div className="text-xs font-semibold uppercase tracking-wider opacity-90 flex items-center gap-1.5">
            <span>👛</span>CURRENT BALANCE
          </div>
          <div className="mt-2 text-4xl font-extrabold">{inr(balance)}</div>
          <div className="text-xs opacity-90 mt-1">
            Used as backup when a number's plan minutes run out.
          </div>
        </div>

        {/* Add funds card */}
        <div className="form-card">
          <div className="text-lg font-bold text-slate-900">Add funds</div>
          <div className="text-xs text-mute mt-1">
            Pay-per-minute backup for when plan minutes run out.
          </div>

          {/* Pack grid */}
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(packs || []).map((p) => {
              const isPicked = !customAmountInt && selectedPackId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => { setSelectedPackId(p.id); setCustomAmount(''); }}
                  disabled={topUpBusy}
                  className={`rounded-lg border-2 p-3 text-center transition ${
                    isPicked
                      ? 'border-sky-500 ring-2 ring-sky-100 bg-sky-50/40'
                      : 'border-slate-200 bg-white hover:border-sky-300'
                  } disabled:opacity-60 disabled:cursor-not-allowed`}
                >
                  <div className="text-lg font-extrabold text-slate-900">{inr(p.amount)}</div>
                </button>
              );
            })}
          </div>

          {/* Custom amount */}
          <div className="mt-3">
            <input
              type="number"
              min={1}
              step={1}
              className="input text-sm"
              placeholder="Custom amount (₹)"
              value={customAmount}
              onChange={(e) => { setCustomAmount(e.target.value); setSelectedPackId(null); }}
              disabled={topUpBusy}
            />
          </div>

          {/* CTA */}
          <button
            onClick={addFunds}
            disabled={topUpBusy || !finalAmount}
            className={`mt-4 w-full px-4 py-2.5 rounded-lg text-white text-sm font-semibold ${BRAND_GRADIENT} disabled:opacity-60`}
          >
            {topUpBusy ? 'Opening Razorpay…' : `Add ${inr(finalAmount)} to wallet`}
          </button>

          {topUpErr && <div className="mt-2 text-xs text-red-600">⚠ {topUpErr}</div>}

          <div className="mt-3 text-[11px] text-mute">
            Wallet funds never expire and are shared across all your numbers.
          </div>
        </div>
      </div>

      {/* ====== Right column: Payment method + Wallet history ====== */}
      <div className="space-y-5">
        {/* Payment method card */}
        <div className="form-card">
          <div className="text-lg font-bold text-slate-900">Payment method</div>
          {paymentMethod ? (
            <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="shrink-0 w-12 h-8 rounded-md bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center uppercase tracking-wider">
                  {paymentMethod.network || 'CARD'}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {paymentMethod.network || 'Card'} ···· {paymentMethod.last4 || '••••'}
                  </div>
                  <div className="text-xs text-mute truncate">
                    Default · charged for plans &amp; recharge
                  </div>
                </div>
              </div>
              <button onClick={removeCard} className="btn-ghost text-xs">Remove</button>
            </div>
          ) : (
            <div className="mt-3 rounded-lg border border-dashed border-slate-300 bg-slate-50/60 p-3 text-xs text-mute text-center">
              No card on file yet. Save one to enable auto-recharge.
            </div>
          )}

          <button
            onClick={saveCard}
            disabled={saveCardBusy}
            className="mt-3 w-full px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-900 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60"
          >
            {saveCardBusy ? 'Opening Razorpay…' : (paymentMethod ? '+ Replace card' : '+ Add payment method')}
          </button>

          {saveCardErr && <div className="mt-2 text-xs text-red-600">⚠ {saveCardErr}</div>}
        </div>

        {/* Wallet history */}
        <div className="form-card">
          <div className="text-lg font-bold text-slate-900 mb-3">Wallet history</div>
          {transactions.length === 0 ? (
            <div className="text-mute text-sm py-3">No transactions yet.</div>
          ) : (
            <div className="overflow-x-auto -mx-1">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-mute text-xs uppercase tracking-wider">
                    <th className="text-left font-semibold py-2 pl-1">Date</th>
                    <th className="text-left font-semibold py-2">Description</th>
                    <th className="text-right font-semibold py-2">Minutes</th>
                    <th className="text-right font-semibold py-2 pr-1">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((t) => (
                    <tr key={t.id} className="border-t border-slate-100">
                      <td className="py-3 pl-1 text-xs text-mute whitespace-nowrap">
                        {fmtDate(t.createdAt)}
                      </td>
                      <td className="py-3 text-slate-900">
                        {t.description || t.kind}
                      </td>
                      <td className={`py-3 text-right ${t.minutesDelta < 0 ? 'text-slate-700' : 'text-slate-900'}`}>
                        {t.minutesDelta ? (t.minutesDelta > 0 ? `+${t.minutesDelta}` : t.minutesDelta) : '—'}
                      </td>
                      <td className={`py-3 pr-1 text-right font-semibold ${
                        Number(t.amountUsd) > 0 ? 'text-emerald-600' : 'text-slate-700'
                      }`}>
                        {t.amountUsd
                          ? (Number(t.amountUsd) > 0 ? `+${inr(Math.abs(t.amountUsd))}` : `−${inr(Math.abs(t.amountUsd))}`)
                          : '—'
                        }
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// AutoRechargeTab — toggle + threshold + amount + "save card" placeholder.
// =============================================================================
function AutoRechargeTab({ numbers, wallet, currentUser, onSaved, onGoWallet }) {
  const paymentMethod = wallet?.paymentMethod || null;
  const hasCard       = !!paymentMethod;

  // Local optimistic state — flip a per-DID toggle instantly while the PATCH
  // call settles. Reverts on error.
  const [pending, setPending] = useState({});      // { [id]: true | false }
  const [err, setErr]         = useState('');

  // Inline save-card flow — used when the user toggles ON for the first
  // time and has no card on file. Opens Razorpay, on success calls back
  // so the toggle proceeds in the same gesture.
  const saveCardInline = async () => {
    await loadRazorpay();
    const order = await api('/api/razorpay/order/save-card', { method: 'POST' });
    return await new Promise((resolve, reject) => {
      const rzp = new window.Razorpay({
        key: order.keyId, order_id: order.orderId, amount: order.amount,
        currency: order.currency || 'INR',
        name: '9278.io',
        description: 'Save card for auto-recharge',
        image: '/favicon.png',
        prefill: order.prefill,
        theme: { color: '#0ea5e9' },
        customer_id: order.customerId,
        save: 1,
        notes: { user_id: String(currentUser?.id || ''), kind: 'save-card' },
        handler: async (resp) => {
          try {
            const verify = await api('/api/razorpay/verify/save-card', {
              method: 'POST',
              body: {
                razorpay_order_id:   resp.razorpay_order_id,
                razorpay_payment_id: resp.razorpay_payment_id,
                razorpay_signature:  resp.razorpay_signature,
              },
            });
            if (verify?.ok) resolve(true);
            else reject(new Error('Card verification failed'));
          } catch (e) { reject(e); }
        },
        modal: { ondismiss: () => reject(new Error('Card save cancelled')), escape: true, animation: true },
      });
      rzp.on('payment.failed', (r) => reject(new Error(r?.error?.description || 'Card save failed')));
      rzp.open();
    });
  };

  const toggleForNumber = async (n, next) => {
    setErr('');
    // Turning ON without a saved card → open the save-card Razorpay flow
    // inline. Once the card is saved, refresh wallet state and proceed to
    // flip the toggle on. If the user cancels Razorpay, the toggle stays
    // OFF and no PATCH is made.
    if (!hasCard && next) {
      setPending((p) => ({ ...p, [n.id]: 'saving' }));
      try {
        await saveCardInline();
        await onSaved?.();         // reloads wallet so paymentMethod populates
      } catch (e) {
        setErr(e.message || 'Could not save card');
        setPending((p) => { const c = { ...p }; delete c[n.id]; return c; });
        return;
      }
      // Fall through — turn the toggle ON now that the card is on file.
    }

    setPending((p) => ({ ...p, [n.id]: next }));
    try {
      await api(`/api/numbers/${n.id}`, {
        method: 'PATCH',
        body: { autoRechargeEnabled: next },
      });
      await onSaved?.();
    } catch (e) {
      setErr(e.message || 'Could not update auto-recharge');
    } finally {
      setPending((p) => { const c = { ...p }; delete c[n.id]; return c; });
    }
  };

  return (
    <div className="mt-6 grid lg:grid-cols-[1fr_300px] gap-6">
      {/* ====== Left column: per-plan list ====== */}
      <div>
        <div className="text-lg font-bold text-slate-900">Auto-recharge per plan</div>
        <div className="text-xs text-mute mt-1">
          Turn auto-recharge on for the plans you want Razorpay to top up automatically using your saved card.
        </div>

        {err && (
          <div className="mt-3 text-xs text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">⚠ {err}</div>
        )}

        {numbers.length === 0 && (
          <div className="mt-4 form-card text-center text-mute">
            No plans yet. Add one from the My Plans tab.
          </div>
        )}

        <div className="mt-4 space-y-3">
          {numbers.map((n) => {
            const p = pending[n.id];
            const isSaving = p === 'saving';
            const isOn = (typeof p === 'boolean') ? p : !!n.autoRechargeEnabled;
            const planLabel = n.plan?.label || 'Starter';
            const planAmount = n.plan?.amount || 0;
            return (
              <div key={n.id} className={`rounded-xl border-2 bg-white p-4 transition ${isOn ? 'border-sky-400 ring-2 ring-sky-100' : 'border-slate-200'}`}>
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-slate-900">⭐ {planLabel} plan</span>
                      <span className="text-xs text-mute">· {inr(planAmount)}/mo</span>
                    </div>
                    <div className="mt-0.5 text-sm font-mono text-sky-600">{n.value}</div>
                    {n.label && <div className="mt-0.5 text-xs text-mute">🏷 {n.label}</div>}
                  </div>

                  {/* Toggle */}
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none shrink-0">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={isOn}
                      onChange={(e) => toggleForNumber(n, e.target.checked)}
                      disabled={pending[n.id] !== undefined}
                    />
                    <span className="relative w-11 h-6 bg-slate-300 rounded-full transition peer-checked:bg-sky-500 after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:w-5 after:h-5 after:transition peer-checked:after:translate-x-5" />
                    <span className="text-sm font-semibold text-slate-900 min-w-[60px]">
                      {isSaving ? 'Saving…' : isOn ? 'On' : 'Off'}
                    </span>
                  </label>
                </div>

                {/* When ON, show which card will be charged */}
                {isOn && (
                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2">
                    <div className="text-xs text-mute">
                      <strong className="text-slate-900">Razorpay will charge</strong> when this plan's minutes run out:
                    </div>
                    {hasCard ? (
                      <div className="flex items-center gap-2">
                        <div className="shrink-0 w-9 h-6 rounded bg-slate-900 text-white text-[9px] font-bold flex items-center justify-center uppercase tracking-wider">
                          {paymentMethod.network || 'CARD'}
                        </div>
                        <div className="text-xs font-semibold text-slate-900">
                          {paymentMethod.network || 'Card'} ···· {paymentMethod.last4 || '••••'}
                        </div>
                      </div>
                    ) : (
                      <button onClick={onGoWallet} className="text-xs text-sky-600 font-semibold hover:underline">
                        Save a card →
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ====== Right column: saved card + how-it-works ====== */}
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-mute uppercase tracking-wider">Saved card</div>
          {hasCard ? (
            <div className="mt-2 flex items-center gap-3">
              <div className="shrink-0 w-12 h-8 rounded-md bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center uppercase tracking-wider">
                {paymentMethod.network || 'CARD'}
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  {paymentMethod.network || 'Card'} ···· {paymentMethod.last4 || '••••'}
                </div>
                <div className="text-xs text-mute">Used for every plan with auto-recharge on</div>
              </div>
            </div>
          ) : (
            <div className="mt-2 text-sm text-slate-700">
              No card on file. Auto-recharge needs a saved card so Razorpay can charge without interrupting calls.
            </div>
          )}
          <button
            className={`mt-3 w-full px-3 py-2 rounded-lg text-white text-sm font-semibold ${BRAND_GRADIENT}`}
            onClick={onGoWallet}
          >
            {hasCard ? 'Manage card →' : '+ Save a card'}
          </button>
        </div>

        <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4 text-xs text-slate-700">
          <div className="font-semibold text-slate-900 mb-1">💡 How it works</div>
          When a plan you've enabled runs out of minutes, Razorpay charges
          the saved card for that plan's amount and resets the cycle —
          calls keep going without manual intervention.
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// RestartPlanModal — confirm + Razorpay flow that re-buys the same plan for
// a DID, resets minutes used, and bumps the cycle dates forward 30 days.
// =============================================================================
function RestartPlanModal({ number: n, currentUser, onClose, onApplied }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr]   = useState('');

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const purchase = async () => {
    setBusy(true); setErr('');
    try {
      await loadRazorpay();
      const order = await api('/api/razorpay/order/restart-plan', {
        method: 'POST', body: { numberId: Number(n.id) },
      });
      const rzp = new window.Razorpay({
        key: order.keyId, order_id: order.orderId, amount: order.amount,
        currency: order.currency || 'INR',
        name: '9278.io',
        description: `Restart ${order.plan.label} plan · ${n.value}`,
        image: '/favicon.png',
        prefill: order.prefill,
        theme: { color: '#0ea5e9' },
        notes: { user_id: String(currentUser?.id || ''), number_id: String(n.id), plan_id: order.plan.id },
        handler: async (resp) => {
          try {
            const verify = await api('/api/razorpay/verify/restart-plan', {
              method: 'POST',
              body: {
                razorpay_order_id:   resp.razorpay_order_id,
                razorpay_payment_id: resp.razorpay_payment_id,
                razorpay_signature:  resp.razorpay_signature,
                numberId: Number(n.id),
              },
            });
            if (verify?.ok) await onApplied?.();
            else throw new Error('Restart verification failed');
          } catch (e) {
            setErr(e.message);
          } finally {
            setBusy(false);
          }
        },
        modal: { ondismiss: () => setBusy(false), escape: true, animation: true },
      });
      rzp.on('payment.failed', (r) => { setErr(r?.error?.description || 'Payment failed'); setBusy(false); });
      rzp.open();
    } catch (e) {
      setErr(e.message); setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div className="relative w-full max-w-md mt-24 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between">
          <div>
            <div className="text-xs font-semibold text-mute uppercase tracking-wider">Restart plan</div>
            <div className="mt-1 text-base font-bold text-slate-900">{n.value}</div>
            <div className="text-xs text-mute">{n.plan?.label} plan · {inr(n.plan?.amount)}</div>
          </div>
          <button onClick={onClose} className="text-2xl text-mute hover:text-slate-900">×</button>
        </div>
        <div className="px-6 py-5 space-y-3 text-sm text-slate-700">
          <p>
            Buying the same plan again resets the minutes counter to <strong>0 of {n.plan?.min}</strong> and
            extends the renewal date by <strong>30 days</strong> from today.
          </p>
          <p className="text-xs text-mute">
            Useful if you've burnt through the plan minutes early and want to refresh the bucket without waiting for the cycle to end.
          </p>
          {err && <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">⚠ {err}</div>}
        </div>
        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between gap-3">
          <button onClick={onClose} className="btn-ghost text-sm">Cancel</button>
          <button
            onClick={purchase}
            disabled={busy}
            className={`px-5 py-2 rounded-lg text-white text-sm font-semibold ${BRAND_GRADIENT}`}
          >
            {busy ? 'Opening Razorpay…' : `Pay ${inr(n.plan?.amount)} →`}
          </button>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// PickNumberToUpgradeModal — shown when the customer clicks "Pick this plan"
// on the Plans catalog and has 2+ DIDs. They pick which DID to upgrade; the
// parent then opens ChangePlanModal pre-selected to the target tier.
// =============================================================================
function PickNumberToUpgradeModal({ numbers, targetPlanId, onClose, onPicked }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl mt-24 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between">
          <div>
            <div className="text-xs font-semibold text-mute uppercase tracking-wider">Upgrade a plan</div>
            <div className="mt-1 text-base font-bold text-slate-900">
              Which number do you want to upgrade?
            </div>
            <div className="text-xs text-mute mt-0.5">
              You'll get credit for the unused days on its current plan.
            </div>
          </div>
          <button onClick={onClose} className="text-2xl text-mute hover:text-slate-900">×</button>
        </div>

        <div className="p-5 space-y-2">
          {numbers.map((n) => {
            const isCurrent = n.plan?.id === targetPlanId;
            return (
              <button
                key={n.id}
                type="button"
                disabled={isCurrent}
                onClick={() => onPicked(n)}
                className={`w-full text-left rounded-xl border-2 p-4 transition flex items-center justify-between gap-3 ${
                  isCurrent
                    ? 'border-slate-200 bg-slate-50 cursor-not-allowed'
                    : 'border-slate-200 bg-white hover:border-sky-400 hover:ring-2 hover:ring-sky-100'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-mono text-sm font-semibold text-slate-900">{n.value}</div>
                  <div className="mt-0.5 text-xs text-mute flex items-center gap-2 flex-wrap">
                    <span>⭐ Currently on <strong className="text-slate-700">{n.plan?.label || 'Starter'}</strong></span>
                    {n.label && <span>· 🏷 {n.label}</span>}
                  </div>
                </div>
                {isCurrent
                  ? <span className="pill bg-slate-700 text-white text-[10px] uppercase tracking-wider">Already on it</span>
                  : <span className="text-xs font-semibold text-sky-600">Upgrade →</span>
                }
              </button>
            );
          })}
        </div>

        <div className="px-6 py-3 border-t border-slate-200 flex justify-end">
          <button onClick={onClose} className="btn-ghost text-sm">Cancel</button>
        </div>
      </div>
    </div>
  );
}

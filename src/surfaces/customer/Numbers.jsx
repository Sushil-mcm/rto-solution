import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../AppContext.jsx';
import { api } from '../../api.js';

// Razorpay Checkout loader — duplicated from Billing.jsx so the per-number
// plan-change dropdown can open the same payment modal without forcing the
// customer to navigate elsewhere. The module-level _rzpLoad cache keeps a
// single <script> injection across both pages within a session.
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

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

// Light polling while any number is mid-provisioning — flips ready/failed in
// the UI without a full reload.
const POLL_INTERVAL_MS = 4000;

// Per-number plan tiers — kept in sync with server/plans.js. The plan id
// drives backend validation; the colour pill drives visibility on the card.
const PLAN_OPTIONS = [
  { id: 'starter', label: 'Starter', pill: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200' },
  { id: 'growth',  label: 'Growth',  pill: 'bg-teal-500/20 text-teal-700 dark:bg-teal-500/30 dark:text-teal-200' },
  { id: 'scale',   label: 'Scale',   pill: 'bg-amber-500/20 text-amber-700 dark:bg-amber-500/30 dark:text-amber-200' },
];
const planPillClass = (id) => (PLAN_OPTIONS.find((p) => p.id === id) || PLAN_OPTIONS[0]).pill;

// Plan-card header band — same sky → indigo → violet gradient as the
// primary action button (`.btn-teal`) so the UI reads as one brand. Used
// across all three tiers for visual consistency.
const planHeaderClass = () =>
  'bg-[linear-gradient(135deg,#0ea5e9_0%,#6366f1_55%,#8b5cf6_110%)]';

const StatusBadge = ({ status }) => {
  const map = {
    ready:       { cls: 'bg-teal-500/20 text-teal-600',  label: '● Live' },
    in_progress: { cls: 'bg-amber-500/20 text-amber-600', label: '⏳ Provisioning' },
    failed:      { cls: 'bg-red-500/20 text-red-600',     label: '✗ Failed' },
  };
  const s = map[status] || { cls: 'bg-slate-300/40 text-slate-600', label: status || 'unprovisioned' };
  return <span className={`pill ${s.cls}`}>{s.label}</span>;
};

export default function Numbers() {
  const { currentUser } = useApp();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [changePlanFor, setChangePlanFor] = useState(null);   // number row being upgraded

  const load = async () => {
    try {
      const r = await api('/api/numbers');
      setData(r);
      setErr('');
    } catch (e) {
      setErr(e.message);
    }
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!data?.numbers?.some((n) => n.status === 'in_progress')) return;
    const t = setInterval(load, POLL_INTERVAL_MS);
    return () => clearInterval(t);
  }, [data]);

  const deleteNumber = async (n) => {
    if (!confirm(`Release ${n.value}? Calls to this number will stop immediately.`)) return;
    try {
      await api(`/api/numbers/${n.id}`, { method: 'DELETE' });
      setActionMsg(`✓ ${n.value} released`);
      await load();
    } catch (e) {
      setActionMsg(`✗ ${e.message}`);
    }
  };

  if (!currentUser) return null;
  if (err) {
    return (
      <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/5 p-4 text-sm text-red-500">
        Couldn't load numbers: {err}
      </div>
    );
  }
  if (!data) return <div className="text-mute">Loading…</div>;

  const { numbers } = data;

  return (
    <div>
      <div className="flex items-start justify-between flex-wrap gap-3">
        <h1 className="text-2xl font-bold">📱 Add New Plans</h1>
        <button
          className="btn-teal text-sm"
          onClick={() => setShowAdd(true)}
        >
          + Add Plan/Number
        </button>
      </div>

      {actionMsg && (
        <div className="mt-3 text-xs text-mute">{actionMsg}</div>
      )}

      <div className="mt-6 space-y-3">
        {numbers.length === 0 && (
          <div className="form-card text-center text-mute">
            No plans yet — click "Add plan" to buy your first plan + number.
          </div>
        )}
        {numbers.map((n) => (
          <div key={n.id} className="form-card overflow-hidden p-0">
            {/* ===== Plan-name header band ============================
                Plan tier is the first thing the customer sees on the
                card, with a brand colour stripe matching the tier. */}
            <div className={`px-5 py-3 ${planHeaderClass()} flex items-center justify-between gap-3 flex-wrap`}>
              <div className="flex items-center gap-2 flex-wrap text-white">
                {/* Header band shows the CUSTOMER'S label for this number
                    ("Sonvasaca", "Telugu Infobip", etc) so each card is
                    immediately identifiable. Plan tier still sits on the
                    inline pill row right below; the price stays here as
                    the at-a-glance cost line. Fall back to the number if
                    the customer hasn't set a label yet. */}
                <span className="text-base sm:text-lg font-bold">⭐ {n.label || n.value}</span>
                <span className="text-sm opacity-90">· {inr(n.plan?.amount || 0)}/mo</span>
              </div>
              <button
                onClick={() => setChangePlanFor(n)}
                className="px-3 py-1.5 rounded-lg bg-white/90 hover:bg-white text-slate-900 text-xs font-semibold transition shadow-sm"
              >
                Change plan
              </button>
            </div>

            {/* ===== Body ============================================ */}
            <div className="p-5 flex items-start justify-between gap-3 flex-wrap">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="font-mono text-lg text-slate-900">{n.value}</div>
                  {/* Plan tier — sits IMMEDIATELY after the number so the
                      customer can scan number → plan at a glance. Compact
                      (just "Starter", no "plan" suffix) because the full
                      "Starter plan · ₹2,999/mo" already sits in the header
                      band above; this pill is the inline shorthand. */}
                  {n.plan?.label && (
                    <span className={`pill text-xs ${planPillClass(n.plan?.id)}`}>
                      ⭐ {n.plan.label}
                    </span>
                  )}
                  {/* Minutes-left — compact format ("250 min left"). Goes
                      amber under 20%, red when exhausted, so the customer
                      notices before a call gets cut off. (Label is now in
                      the header band above — no need to repeat it here.) */}
                  <MinutesLeftPill n={n} />
                  <StatusBadge status={n.status} />
                </div>
                {n.error && (
                  <div className="text-xs text-red-500 mt-1">⚠ {n.error}</div>
                )}
                <NumberRentalLine n={n} />
              </div>

              <div className="flex flex-col items-end gap-2">
                <Link to={`/dashboard/kb?n=${n.id}`} className="btn-ghost text-xs">
                  🧠 Edit agent
                </Link>
                {!n.isPrimary && (
                  <button className="btn-ghost text-xs text-red-500" onClick={() => deleteNumber(n)}>
                    Release
                  </button>
                )}
                {n.isPrimary && (
                  <span className="text-xs text-mute">Cannot release primary</span>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {showAdd && (
        <AddNumberModal
          currentUser={currentUser}
          onClose={() => setShowAdd(false)}
          onAdded={async () => { setShowAdd(false); await load(); }}
        />
      )}

      {changePlanFor && (
        <ChangePlanModal
          number={changePlanFor}
          currentUser={currentUser}
          onClose={() => setChangePlanFor(null)}
          onApplied={async (msg) => {
            setActionMsg(msg);
            setChangePlanFor(null);
            await load();
          }}
        />
      )}
    </div>
  );
}

// Per-number rental line — shows activation date + next rental anchor.
// The rental cycle is independent of the user's plan; each DID is metered
// on its own 30-day window from activatedAt.
function NumberRentalLine({ n }) {
  if (!n.activatedAt) return null;
  const fmt = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const next = n.nextRentalAt ? new Date(n.nextRentalAt) : null;
  const days = next ? Math.ceil((next.getTime() - Date.now()) / (1000 * 60 * 60 * 24)) : null;
  const tone =
      n.rentStatus === 'overdue' || (days != null && days < 0) ? 'text-red-600'
    : days != null && days <= 5                                ? 'text-amber-600'
    :                                                            'text-mute';
  return (
    <div className={`text-xs mt-1 ${tone}`}>
      📅 Activated <strong>{fmt(n.activatedAt)}</strong>
      {next && (
        <>
          {' · '}
          renews <strong>{fmt(next)}</strong>
          {days != null && ` (${days < 0 ? `${Math.abs(days)}d overdue` : `${days}d left`})`}
        </>
      )}
    </div>
  );
}

// Minutes-left pill — sits next to the plan label so the customer can read
// "Starter plan · 217 min left" at a glance. Falls back gracefully if the
// /api/numbers payload doesn't include usage data (e.g. MCP is hung).
function MinutesLeftPill({ n }) {
  const total = Number(n.planMinutes ?? n.plan?.min ?? 0);
  if (!total) return null;
  const used = Number(n.minutesUsedCycle ?? 0);
  const left = Math.max(0, total - used);
  const ratio = total > 0 ? left / total : 0;

  const tone = left === 0
    ? 'bg-red-500/15 text-red-700'
    : ratio < 0.2
      ? 'bg-amber-500/15 text-amber-700'
      : 'bg-emerald-500/15 text-emerald-700';

  return (
    <span
      className={`pill text-xs ${tone}`}
      title={`${used.toFixed(2)} of ${total} included minutes used this cycle`}
    >
      ⏱ {Math.floor(left).toLocaleString('en-IN')} min left
    </span>
  );
}

// =============================================================================
// PlanCard — rich plan tile shared by ChangePlanModal and AddNumberModal.
// Mirrors the marketing pricing page: label + sub + price, a quick-stats
// line, then the full ✓ perks checklist. Badges call out current/featured
// status; the whole card is one button.
// =============================================================================
function PlanCard({ plan, isSelected, isCurrent, isFeatured, disabled, onClick }) {
  const agentsLabel = plan.agents >= 999 ? 'Unlimited agents' : `${plan.agents} agent${plan.agents === 1 ? '' : 's'}`;
  const subline = `${plan.min} included min · ₹${plan.rate}/min eff. · ${agentsLabel}`;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`relative text-left rounded-xl border-2 transition p-5 h-full flex flex-col ${
        isCurrent
          ? 'border-slate-200 bg-slate-50 cursor-not-allowed'
          : isSelected
            ? 'border-sky-500 ring-4 ring-sky-100 bg-white shadow-lg'
            : 'border-slate-200 bg-white hover:border-sky-300 hover:shadow-md'
      }`}
    >
      {isFeatured && !isCurrent && (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold uppercase tracking-wider">
          Most popular
        </span>
      )}
      {isCurrent && (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-slate-700 text-white text-[10px] font-bold uppercase tracking-wider">
          Current plan
        </span>
      )}

      {/* Header — label + sub */}
      <div className="text-lg font-extrabold text-slate-900">{plan.label}</div>
      {plan.sub && <div className="text-xs text-mute mt-0.5">{plan.sub}</div>}

      {/* Price */}
      <div className="mt-3 flex items-end gap-1">
        <span className="text-3xl font-extrabold text-slate-900">₹{Number(plan.amount).toLocaleString('en-IN')}</span>
        <span className="text-xs text-mute pb-1">/mo</span>
      </div>

      {/* Quick stats line — mirrors the marketing card's compact summary */}
      <div className="text-[11px] text-mute mt-1 leading-snug">{subline}</div>

      {/* Perks checklist */}
      <ul className="mt-4 space-y-1.5 text-xs text-slate-700 flex-1">
        {(plan.perks || []).map((perk, i) => (
          <li key={i} className="flex items-start gap-2">
            <span className="shrink-0 mt-0.5 w-3.5 h-3.5 rounded-full bg-teal-100 text-teal-600 flex items-center justify-center text-[9px] font-bold">✓</span>
            <span>{perk}</span>
          </li>
        ))}
      </ul>

      {/* Selected indicator pinned to the card foot */}
      {isSelected && !isCurrent && (
        <div className="mt-3 pt-3 border-t border-slate-100 text-xs font-semibold text-sky-600 text-center">
          ✓ Selected
        </div>
      )}
    </button>
  );
}

// =============================================================================
// ChangePlanModal — opens when the customer clicks "Change plan" on a number
// card. Shows the three plan cards, fetches a server-side pro-rata quote for
// the highlighted tier (credit for unused days on the current plan), and
// opens Razorpay for the discounted amount.
// =============================================================================
export function ChangePlanModal({ number, currentUser, onClose, onApplied, defaultPlanId }) {
  const [plans, setPlans]       = useState([]);
  // Honour an explicit defaultPlanId when the modal is opened from the
  // Plans-catalog tab on Billing (so "Pick this plan" pre-selects the card
  // the customer just clicked). Falls back to the next-tier-up below.
  const [selectedId, setSelectedId] = useState(defaultPlanId || null);
  const [quote, setQuote]       = useState(null);
  const [quoteErr, setQuoteErr] = useState('');
  const [err, setErr]           = useState('');
  const [busy, setBusy]         = useState(false);

  // Lock body scroll + close on Escape.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [onClose]);

  // Fetch the plan catalog (drives the 3 plan cards).
  useEffect(() => {
    (async () => {
      try {
        const r = await api('/api/plans');
        const list = (r.plans || []).slice().sort((a, b) => (a.amount || 0) - (b.amount || 0));
        setPlans(list);
      } catch (e) { setErr(e.message); }
    })();
  }, []);

  // Pre-select the next-tier-up by default (or whichever isn't current).
  useEffect(() => {
    if (!plans.length || selectedId) return;
    const current = number?.plan?.id;
    const alt = plans.find((p) => p.id !== current) || plans[0];
    setSelectedId(alt.id);
  }, [plans, number, selectedId]);

  // Fetch the pro-rata quote whenever the customer highlights a different plan.
  useEffect(() => {
    if (!selectedId || !number?.id) return;
    let cancelled = false;
    setQuote(null); setQuoteErr('');
    (async () => {
      try {
        const r = await api(`/api/numbers/${number.id}/change-plan-quote?planId=${selectedId}`);
        if (!cancelled) setQuote(r.quote || null);
      } catch (e) {
        if (!cancelled) setQuoteErr(e.message);
      }
    })();
    return () => { cancelled = true; };
  }, [selectedId, number?.id]);

  const fmtInr  = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
  const fmtDate = (iso) => iso
    ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';

  const purchase = async () => {
    if (!selectedId || !quote) return;
    setBusy(true); setErr('');
    try {
      await loadRazorpay();
      const order = await api('/api/razorpay/order/number-plan', {
        method: 'POST', body: { numberId: Number(number.id), planId: selectedId },
      });
      const rzp = new window.Razorpay({
        key:         order.keyId,
        order_id:    order.orderId,
        amount:      order.amount,
        currency:    order.currency || 'INR',
        name:        '9278.io',
        description: `Plan change · ${number.value} → ${order.plan.label}`,
        image:       '/favicon.png',
        prefill:     order.prefill,
        theme:       { color: '#0ea5e9' },
        notes: {
          user_id:   String(currentUser?.id || ''),
          number_id: String(number.id),
          plan_id:   selectedId,
        },
        handler: async (resp) => {
          try {
            const verify = await api('/api/razorpay/verify/number-plan', {
              method: 'POST',
              body: {
                razorpay_order_id:   resp.razorpay_order_id,
                razorpay_payment_id: resp.razorpay_payment_id,
                razorpay_signature:  resp.razorpay_signature,
                numberId: Number(number.id),
                planId:   selectedId,
              },
            });
            if (verify?.ok) {
              onApplied?.(`✓ ${number.value} is now on ${order.plan.label}`);
              onClose();
            } else {
              throw new Error('Plan change verification failed');
            }
          } catch (e) {
            setErr(e.message);
          } finally {
            setBusy(false);
          }
        },
        modal: {
          ondismiss: () => setBusy(false),
          escape: true, animation: true,
        },
      });
      rzp.on('payment.failed', (r) => {
        setErr(r?.error?.description || 'Payment failed');
        setBusy(false);
      });
      rzp.open();
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div
        className="relative w-full max-w-4xl mt-12 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* === Header ============================================== */}
        <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold text-mute uppercase tracking-wider">Change plan</div>
            <div className="mt-1 text-lg font-bold text-slate-900">
              {number?.value}
              {number?.label && <span className="text-sm text-mute font-normal ml-2">· {number.label}</span>}
            </div>
            <div className="mt-0.5 text-xs text-mute">
              Currently on <strong>{number?.plan?.label}</strong> · {fmtInr(number?.plan?.amount)}/mo
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-2xl text-mute hover:text-slate-900">×</button>
        </div>

        {err && (
          <div className="mx-6 mt-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">⚠ {err}</div>
        )}

        {/* === Plan cards ========================================== */}
        <div className="p-6 grid md:grid-cols-3 gap-4">
          {plans.length === 0 && <div className="text-mute md:col-span-3">Loading plans…</div>}
          {plans.map((p) => (
            <PlanCard
              key={p.id}
              plan={p}
              isCurrent={number?.plan?.id === p.id}
              isSelected={selectedId === p.id}
              isFeatured={p.id === 'growth'}
              disabled={number?.plan?.id === p.id || busy}
              onClick={() => setSelectedId(p.id)}
            />
          ))}
        </div>

        {/* === Pro-rata quote panel =============================== */}
        {selectedId && number?.plan?.id !== selectedId && (
          <div className="mx-6 mb-4 rounded-xl border border-sky-200 bg-sky-50/50 p-5">
            <div className="text-xs font-semibold text-sky-700 uppercase tracking-wider">You pay today</div>
            {quoteErr && <div className="mt-2 text-sm text-red-600">⚠ {quoteErr}</div>}
            {!quote && !quoteErr && <div className="mt-2 text-sm text-mute">Calculating…</div>}
            {quote && (
              <>
                <div className="mt-2 grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
                  <div className="flex justify-between border-b border-sky-100 pb-1.5">
                    <span className="text-mute">{quote.targetPlan.label} plan</span>
                    <span className="font-semibold text-slate-900">{fmtInr(quote.targetPlan.amount)}</span>
                  </div>
                  <div className="flex justify-between border-b border-sky-100 pb-1.5">
                    <span className="text-mute">
                      Credit for {quote.daysRemaining.toFixed(0)} unused day{quote.daysRemaining === 1 ? '' : 's'}
                    </span>
                    <span className="font-semibold text-emerald-600">− {fmtInr(quote.creditInr)}</span>
                  </div>
                  <div className="flex justify-between sm:col-span-2 pt-1">
                    <span className="font-semibold text-slate-900">Total today</span>
                    <span className="text-2xl font-extrabold text-slate-900">{fmtInr(quote.amountInr)}</span>
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-sky-100 grid sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <div className="text-mute uppercase tracking-wider font-semibold">New plan starts</div>
                    <div className="mt-0.5 text-slate-900 font-semibold">{fmtDate(quote.newActivatedAt)}</div>
                  </div>
                  <div>
                    <div className="text-mute uppercase tracking-wider font-semibold">Renews on</div>
                    <div className="mt-0.5 text-slate-900 font-semibold">{fmtDate(quote.newExpiresAt)}</div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* === Footer / CTA ======================================== */}
        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between gap-3">
          <button onClick={onClose} className="btn-ghost text-sm">Cancel</button>
          <button
            onClick={purchase}
            disabled={!quote || busy || number?.plan?.id === selectedId}
            className="btn-teal text-sm px-6"
          >
            {busy ? 'Opening Razorpay…' : (quote ? `Pay ${fmtInr(quote.amountInr)} →` : 'Pick a plan')}
          </button>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// AddNumberModal — single-step "buy a plan, get a number" flow:
//   1. Customer picks a plan tier (Starter / Growth / Scale)
//   2. Backend auto-assigns the next available DID + opens Razorpay
//   3. Confirmation card shows the assigned number + activation dates
// =============================================================================
export function AddNumberModal({ currentUser, onClose, onAdded }) {
  const [plans, setPlans]               = useState([]);
  const [selectedPlan, setSelectedPlan] = useState(null);   // plan catalog entry
  const [preview, setPreview]           = useState(null);   // server's auto-assigned DID + dates
  const [busy, setBusy]                 = useState(false);
  const [err, setErr]                   = useState('');

  // Lock body scroll + close on Escape.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [onClose]);

  // Fetch plan catalog on mount.
  useEffect(() => {
    (async () => {
      try {
        const r = await api('/api/plans');
        const list = (r.plans || []).slice().sort((a, b) => (a.amount || 0) - (b.amount || 0));
        setPlans(list);
      } catch (e) { setErr(e.message); }
    })();
  }, []);

  const fmtInr  = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
  const fmtDate = (iso) => iso
    ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';

  // Buy: open Razorpay for the chosen plan. The backend auto-assigns the DID
  // and bakes the assignment into the order id, so we don't need to send a
  // phoneNumber from the client.
  const purchase = async () => {
    if (!selectedPlan) return;
    setBusy(true); setErr('');
    try {
      await loadRazorpay();
      const order = await api('/api/razorpay/order/new-number-plan', {
        method: 'POST', body: { planId: selectedPlan.id },
      });
      // Capture the auto-assigned DID + activation dates from the order so we
      // can show the confirmation panel even before the Razorpay handler runs.
      setPreview(order);

      const rzp = new window.Razorpay({
        key:         order.keyId,
        order_id:    order.orderId,
        amount:      order.amount,
        currency:    order.currency || 'INR',
        name:        '9278.io',
        description: `${order.plan.label} plan + ${order.number.value}`,
        image:       '/favicon.png',
        prefill:     order.prefill,
        theme:       { color: '#0ea5e9' },
        notes: {
          user_id: String(currentUser?.id || ''),
          plan_id: selectedPlan.id,
        },
        handler: async (resp) => {
          try {
            const verify = await api('/api/razorpay/verify/new-number-plan', {
              method: 'POST',
              body: {
                razorpay_order_id:   resp.razorpay_order_id,
                razorpay_payment_id: resp.razorpay_payment_id,
                razorpay_signature:  resp.razorpay_signature,
                planId:      selectedPlan.id,
                phoneNumber: order.number.value,
              },
            });
            if (verify?.ok) await onAdded();
            else throw new Error('Plan purchase verification failed');
          } catch (e) {
            setErr(e.message || 'Could not finalize the purchase');
          } finally {
            setBusy(false);
          }
        },
        modal: {
          ondismiss: () => setBusy(false),
          escape: true, animation: true,
        },
      });
      rzp.on('payment.failed', (r) => {
        setErr(r?.error?.description || 'Payment failed');
        setBusy(false);
      });
      rzp.open();
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div
        className="relative w-full max-w-4xl mt-12 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* === Header ============================================== */}
        <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold text-mute uppercase tracking-wider">Add a plan</div>
            <div className="mt-1 text-lg font-bold text-slate-900">Pick a plan — we'll assign your phone number</div>
            <div className="mt-0.5 text-xs text-mute">
              Each plan comes with one new phone number, included minutes, and its own 30-day cycle.
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-2xl text-mute hover:text-slate-900">×</button>
        </div>

        {err && (
          <div className="mx-6 mt-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">⚠ {err}</div>
        )}

        {/* === Plan cards ========================================== */}
        <div className="p-6 grid md:grid-cols-3 gap-4">
          {plans.length === 0 && <div className="text-mute md:col-span-3">Loading plans…</div>}
          {plans.map((p) => (
            <PlanCard
              key={p.id}
              plan={p}
              isCurrent={false}
              isSelected={selectedPlan?.id === p.id}
              isFeatured={p.id === 'growth'}
              disabled={busy}
              onClick={() => setSelectedPlan(p)}
            />
          ))}
        </div>

        {/* === Confirmation panel ================================= */}
        {selectedPlan && (
          <div className="mx-6 mb-4 rounded-xl border border-sky-200 bg-sky-50/50 p-5">
            <div className="text-xs font-semibold text-sky-700 uppercase tracking-wider">Order summary</div>
            <div className="mt-2 grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
              <div className="flex justify-between border-b border-sky-100 pb-1.5">
                <span className="text-mute">{selectedPlan.label} plan</span>
                <span className="font-semibold text-slate-900">{fmtInr(selectedPlan.amount)}</span>
              </div>
              <div className="flex justify-between border-b border-sky-100 pb-1.5">
                <span className="text-mute">Phone number</span>
                <span className="font-mono text-slate-900">
                  {preview?.number?.value || '— assigned at checkout —'}
                </span>
              </div>
              <div className="flex justify-between sm:col-span-2 pt-1">
                <span className="font-semibold text-slate-900">Total today</span>
                <span className="text-2xl font-extrabold text-slate-900">{fmtInr(selectedPlan.amount)}</span>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-sky-100 grid sm:grid-cols-2 gap-2 text-xs">
              <div>
                <div className="text-mute uppercase tracking-wider font-semibold">Plan starts</div>
                <div className="mt-0.5 text-slate-900 font-semibold">
                  {preview?.activatesAt ? fmtDate(preview.activatesAt) : 'Today, on payment'}
                </div>
              </div>
              <div>
                <div className="text-mute uppercase tracking-wider font-semibold">Renews on</div>
                <div className="mt-0.5 text-slate-900 font-semibold">
                  {preview?.expiresAt
                    ? fmtDate(preview.expiresAt)
                    : fmtDate(new Date(Date.now() + 30 * 86400 * 1000).toISOString())
                  }
                </div>
              </div>
            </div>
          </div>
        )}

        {/* === Footer / CTA ======================================== */}
        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between gap-3">
          <button onClick={onClose} className="btn-ghost text-sm">Cancel</button>
          <button
            onClick={purchase}
            disabled={!selectedPlan || busy}
            className="btn-teal text-sm px-6"
          >
            {busy
              ? 'Opening Razorpay…'
              : (selectedPlan ? `Pay ${fmtInr(selectedPlan.amount)} →` : 'Pick a plan')
            }
          </button>
        </div>
      </div>
    </div>
  );
}


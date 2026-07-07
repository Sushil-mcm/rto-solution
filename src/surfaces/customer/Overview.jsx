import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../AppContext.jsx';
import { api } from '../../api.js';

const fmtDuration = (s) => {
  if (!s) return '0s';
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return m ? `${m}m ${sec}s` : `${sec}s`;
};

export default function Overview({ rechargeOn }) {
  const { currentUser } = useApp();
  const [stats, setStats] = useState(null);
  const [statsErr, setStatsErr] = useState('');
  const [statsLoading, setStatsLoading] = useState(true);

  const [sentiment, setSentiment] = useState(null);
  const [mcpOverview, setMcpOverview] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [topupBusy, setTopupBusy] = useState(false);
  const [topupMsg, setTopupMsg] = useState('');
  // Per-number agent list — drives the per-number stats table. Starts as
  // `null` (NOT `[]`) so the stats area can hold off rendering anything
  // until we know how many DIDs the account has; otherwise the customer
  // sees the aggregate-cards view flash for a second before being
  // replaced by the per-number table.
  const [numbers, setNumbers] = useState(null);
  // Recent call rows — used to derive per-DID stat breakdowns for the
  // "Per number" view of the stats grid. Already-cached endpoint, so it
  // costs nothing on cold loads beyond a single HTTP round-trip.
  const [calls, setCalls] = useState([]);

  const refreshWallet = async () => {
    try {
      const w = await api('/api/wallet');
      setWallet(w.wallet);
    } catch {}
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api('/api/twilio/stats');
        if (!cancelled) setStats(data);
      } catch (e) {
        if (!cancelled) setStatsErr(e.message);
      } finally {
        if (!cancelled) setStatsLoading(false);
      }
      // Sentiment + tenant-wide overview were leaking cross-tenant data because
      // MCP get_sentiment/get_overview don't filter by agent. Admin-only.
      if (currentUser?.role === 'admin') {
        try {
          const s = await api('/api/mcp/sentiment?days=30');
          if (!cancelled) setSentiment(s.data || null);
        } catch {}
        try {
          const o = await api('/api/mcp/overview');
          if (!cancelled) setMcpOverview(o.data || null);
        } catch {}
      }
      if (!cancelled) await refreshWallet();
      try {
        const r = await api('/api/numbers');
        if (!cancelled) setNumbers(r.numbers || []);
      } catch {}
      try {
        const c = await api('/api/twilio/calls?limit=500');
        if (!cancelled) setCalls(c.calls || []);
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [currentUser?.role]);

  const quickTopUp = async () => {
    setTopupBusy(true);
    setTopupMsg('');
    try {
      const r = await api('/api/wallet/topup', { method: 'POST', body: { pack: 'starter' } });
      setTopupMsg(`✓ +${r.charged.minutes} min added · charged ₹${Number(r.charged.amountUsd || 0).toLocaleString('en-IN')} to ${r.charged.descriptor}`);
      await refreshWallet();
    } catch (e) {
      setTopupMsg(`✗ ${e.message}`);
    } finally {
      setTopupBusy(false);
    }
  };

  if (!currentUser) return null;

  const company = currentUser.company || currentUser.name || 'there';
  const number = currentUser.number?.value || '— no number assigned —';
  const planMin = currentUser.plan?.min || 0;
  // ALL-TIME usage drives the "minutes left" math (per product spec). Monthly
  // is kept as a parenthetical secondary figure.
  const minUsedAllTime = stats?.minutesUsedAllTime ?? Number(currentUser.minutesUsed) ?? 0;
  const minUsedMonth   = stats?.minutesUsedThisMonth ?? 0;
  const planLeft = Math.max(0, planMin - minUsedAllTime);
  const walletMin = wallet?.walletMinutes ?? currentUser.walletMinutes ?? 0;
  const minLeft = Math.max(0, planLeft + walletMin);
  const minTotal = planMin + walletMin;
  const pct = minTotal > 0 ? Math.min(100, (minLeft / minTotal) * 100) : 0;
  const lowThreshold = wallet?.lowBalanceThreshold ?? currentUser.lowBalanceThreshold ?? 20;
  const isLow = minLeft <= lowThreshold;
  const autoTopupOn = wallet?.autoTopupEnabled ?? currentUser.autoTopupEnabled;

  return (
    <div>
      {/* "Welcome back, {company}" moved to the sidebar (below the logo) so
          it persists across every dashboard tab. The per-number "live at" line
          is dropped — customers can have multiple DIDs, so a single number
          there is misleading; the Numbers tab lists them all. */}

      {statsErr && (
        <div className="mt-4 text-xs text-amber-400">⚠ Live stats unavailable: {statsErr}</div>
      )}

      <ProvisioningBanner />
      {/* PlanExpiryBanner removed — plans are now per-number, so a single
          account-level expiry banner no longer applies. Per-DID renewal
          dates surface on the Numbers tab and the per-number Phone-number
          plan cards on Billing. */}

      {isLow && (
        <div className="mt-6 rounded-lg border-2 border-amber-500/60 bg-amber-500/10 p-4 flex items-start gap-3">
          <span className="text-2xl">⏰</span>
          <div className="flex-1">
            <div className="font-semibold text-amber-400">Low minutes — only {minLeft.toFixed(1)} left</div>
            <p className="text-sm text-mute mt-1">
              You're at or below your low-balance threshold ({lowThreshold} min).
              {autoTopupOn
                ? <> Auto-topup is <strong className="text-teal-400">ON</strong> — we'll charge your card for 100 more minutes shortly.</>
                : <> Top up now to keep your agent answering calls without interruption.</>}
            </p>
            <div className="mt-3 flex gap-2 items-center">
              {!autoTopupOn && (
                <button className="btn-teal text-sm" onClick={quickTopUp} disabled={topupBusy}>
                  {topupBusy ? 'Charging…' : '⚡ Top up 83 min (₹1,000)'}
                </button>
              )}
              <Link to="/dashboard/billing" className="btn-ghost text-sm">Manage wallet →</Link>
              {topupMsg && <span className="text-xs text-mute ml-2">{topupMsg}</span>}
            </div>
          </div>
        </div>
      )}

      {/*
       * Auto-recharge warning relocated to /dashboard/account — kept here as
       * a reference. Overview is meant for at-a-glance status (minutes left,
       * call activity); long-form policy warnings belong on the account page.
       *
      {!rechargeOn && currentUser.number?.value && (
        <div className="mt-6 rounded-lg border border-amber-500/40 bg-amber-500/5 p-4 flex items-start gap-3">
          <span className="text-2xl">⚠️</span>
          <div className="flex-1">
            <div className="font-semibold text-amber-400">Your phone number is NOT on auto-recharge</div>
            <p className="text-sm text-mute mt-1">
              If your monthly ₹{Number(currentUser.number?.price || 0).toLocaleString('en-IN')} charge fails or auto-recharge is off, <strong>your phone number will be deactivated</strong> within 7 days — and you won't be able to use any of your purchased minutes until you reactivate. Turn on auto-recharge to keep your number safe.
            </p>
            <Link to="/dashboard/billing" className="btn-teal mt-3 text-sm inline-block">Turn on auto-recharge →</Link>
          </div>
        </div>
      )}
       */}

      {/* Per-number stats table is the only view now — for ANY DID count,
          including single-DID accounts (one row + a totals footer is still
          more informative than the legacy 4-card aggregate). `numbers === null`
          means /api/numbers hasn't resolved yet — show a skeleton instead of
          flashing the wrong view. Only fall back to the legacy aggregate
          cards if the customer literally has zero DIDs yet (brand-new signup
          mid-provisioning). */}
      {numbers === null ? (
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white animate-pulse">
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50 h-9" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="px-5 py-3 border-b border-slate-100 last:border-b-0 h-14" />
          ))}
        </div>
      ) : numbers.length >= 1 ? (
        <div className="mt-6">
          <PerNumberStatsTable
            numbers={numbers}
            calls={calls}
            ratePerMin={stats?.ratePerMin || 0}
          />
        </div>
      ) : (
      <div className="mt-6 grid sm:grid-cols-4 gap-4">
        <div className="form-card">
          <div className="text-sm text-mute">Minutes left</div>
          <div className={`mt-1 text-3xl font-bold ${isLow ? 'text-amber-400' : 'text-teal-400'}`}>
            {minLeft.toFixed(1)} <span className="text-sm font-normal text-mute">/ {minTotal}</span>
          </div>
          <div className="mt-2 h-2 bg-ink-800 rounded">
            <div className={`h-2 rounded ${isLow ? 'bg-amber-400' : 'bg-teal-400'}`} style={{ width: `${pct}%` }} />
          </div>
          <div className="text-xs text-mute mt-2">
            {planLeft.toFixed(1)} plan + {walletMin.toFixed(1)} wallet · {minUsedAllTime.toFixed(1)} used all-time ({minUsedMonth.toFixed(1)} this month)
          </div>
        </div>
        <div className="form-card">
          <div className="text-sm text-mute">Calls today</div>
          <div className="mt-1 text-3xl font-bold">
            {statsLoading ? <span className="text-slate-300">…</span> : (stats?.callsToday ?? 0)}
          </div>
          <div className="text-xs text-mute mt-2">{stats?.callsThisMonth ?? 0} this month</div>
        </div>
        <div className="form-card">
          <div className="text-sm text-mute">Avg duration</div>
          <div className="mt-1 text-3xl font-bold">
            {statsLoading ? <span className="text-slate-300">…</span> : fmtDuration(stats?.avgDurationSec || 0)}
          </div>
          <div className="text-xs text-mute mt-2">Across completed calls</div>
        </div>
        {currentUser?.role === 'admin' && sentiment ? (
          <div className="form-card">
            <div className="text-sm text-mute">Sentiment</div>
            <div className={`mt-1 text-3xl font-bold ${
              (sentiment?.avg_sentiment_score ?? 0) >= 0.3 ? 'text-sky-600'
              : (sentiment?.avg_sentiment_score ?? 0) <= -0.1 ? 'text-red-600'
              : 'text-amber-600'
            }`}>
              {sentiment ? (sentiment.avg_sentiment_score >= 0 ? '+' : '') + sentiment.avg_sentiment_score.toFixed(2) : '—'}
            </div>
            <div className="text-xs text-mute mt-2">
              {`${sentiment.sentiment_percentages?.positive ?? 0}% positive · ${sentiment.total_calls} calls (tenant-wide)`}
            </div>
          </div>
        ) : (
          <div className="form-card">
            <div className="text-sm text-mute">Total minutes used</div>
            <div className="mt-1 text-3xl font-bold text-sky-600">
              {statsLoading ? (
                <span className="text-slate-300">…</span>
              ) : (
                <>
                  {Number(stats?.minutesUsedAllTime || 0).toFixed(1)}
                  <span className="text-sm font-normal text-mute"> min</span>
                  <span className="text-sm font-normal text-mute">
                    {' '}({Number(stats?.minutesUsedThisMonth || 0).toFixed(1)} this month)
                  </span>
                </>
              )}
            </div>
            <div className="text-xs text-mute mt-2">
              {stats?.allTimeSpendInr != null ? `≈ ₹${Number(stats.allTimeSpendInr).toLocaleString('en-IN')} at ₹${stats.ratePerMin}/min` : 'All-time usage'}
            </div>
          </div>
        )}
      </div>
      )}

      {mcpOverview && (
        <div className="mt-4 rounded-lg border border-teal-500/20 bg-teal-500/5 p-4 text-sm flex items-center gap-6">
          <span className="text-xs text-teal-400 uppercase font-semibold">9278 dashboard</span>
          <span><span className="text-mute">Calls today:</span> <strong>{mcpOverview.calls_today}</strong></span>
          <span><span className="text-mute">Answer rate:</span> <strong>{mcpOverview.answer_rate}%</strong></span>
          <span><span className="text-mute">Running agents:</span> <strong>{mcpOverview.running_agents} / {mcpOverview.total_agents}</strong></span>
        </div>
      )}

      {/* "Agent & number" summary card removed for every account size —
          the per-number table above already shows agent, voice (in
          brackets after the number), and DID for every line. Quick
          actions now spans the full content width. */}
      <div className="mt-8 grid gap-4 grid-cols-1">
        <div className="form-card">
          <div className="font-medium">Quick actions</div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <Link to="/dashboard/kb" className="btn-ghost text-sm text-center">🧠 Edit Knowledge &amp; Agent</Link>
            <Link to="/dashboard/billing" className="btn-teal text-sm text-center">💳 Buy more minutes</Link>
            <Link to="/dashboard/calls" className="btn-ghost text-sm text-center col-span-2">📥 View call history</Link>
          </div>
          {currentUser?.number?.value && (
            <p className="mt-3 text-xs text-mute">
              📞 To test, dial <span className="font-mono text-slate-900">{currentUser.number.value}</span> from your phone.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function ProvisioningBanner() {
  const { currentUser } = useApp();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [localStatus, setLocalStatus] = useState(currentUser?.provisioning?.status || 'unprovisioned');
  const [localErr, setLocalErr] = useState(currentUser?.provisioning?.error || null);

  if (!currentUser?.number?.value) return null;

  const status = localStatus;
  const error = localErr;

  const provision = async () => {
    setBusy(true); setMsg('');
    try {
      const r = await api('/api/provision/me', { method: 'POST' });
      setMsg('✓ ' + (r.log || []).join(' · '));
      setLocalStatus('ready');
      setLocalErr(null);
    } catch (e) {
      setMsg('✗ ' + e.message);
      setLocalStatus('failed');
      setLocalErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  // When the number is fully provisioned, the "● Live · taking calls" pill in
  // the page header already conveys that — no need for a verbose debug banner
  // exposing internal slug + room names to the customer.
  if (status === 'ready') return null;

  return (
    <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/5 p-4 flex items-start gap-3">
      <span className="text-2xl">📞</span>
      <div className="flex-1">
        <div className="font-semibold text-amber-400">
          Inbound calling: {status === 'in_progress' ? 'in progress…' : status === 'failed' ? 'failed' : 'not provisioned yet'}
        </div>
        <p className="text-sm text-mute mt-1">
          {status === 'failed'
            ? <>Last error: {error || 'unknown'}. Retry to recreate the SIP trunk + dispatch rule + agent on 9278.</>
            : <>Click below to set up your inbound calling, routing, and voice agent.</>
          }
        </p>
        <div className="mt-3 flex items-center gap-2">
          <button className="btn-teal text-sm" onClick={provision} disabled={busy}>
            {busy ? 'Provisioning…' : 'Provision inbound now'}
          </button>
          {msg && <span className="text-xs text-mute">{msg}</span>}
        </div>
      </div>
    </div>
  );
}

// PlanExpiryBanner removed — plans are per-number now and don't share a
// single account-level expiry. Per-DID renewal dates surface on the
// Numbers tab and the per-number Phone-number plan cards on Billing.

// =============================================================================
// PerNumberStatsTable
//
// Renders the same four metrics the aggregate cards do (minutes left, calls
// today, calls this month, avg duration), but with one row per DID so a
// customer who runs many numbers can see which line is hot and which is
// idle without doing the maths themselves.
//
// All inputs are already in memory — `numbers` from /api/numbers (includes
// per-DID planMinutes / minutesUsedCycle) and `calls` from /api/twilio/calls
// (cached endpoint). We bucket calls by their `to` digits to derive the
// per-DID call counts + average duration. No extra network round-trips.
// =============================================================================
function PerNumberStatsTable({ numbers, calls, ratePerMin }) {
  // UTC start-of-day / start-of-month bookmarks; matches how the backend
  // builds the aggregate stats so the per-row figures sum to the same total.
  const todayStart = (() => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return d.getTime(); })();
  const monthStart = (() => { const d = new Date(); d.setUTCDate(1); d.setUTCHours(0, 0, 0, 0); return d.getTime(); })();

  const digits = (s) => String(s || '').replace(/\D+/g, '');
  // For each DID we keep BOTH a call-attempt count AND the total seconds
  // for that window, so the table can show "57 calls · 41m used this
  // month" — call attempts answer "is the line busy?" and minutes answer
  // "is the plan going to run out?". Both matter, and customers were
  // having to bounce to the Calls tab to combine them.
  const buckets = new Map();
  const emptyBucket = () => ({
    todayCalls: 0, todaySec: 0,
    monthCalls: 0, monthSec: 0,
    durTotal: 0, durCount: 0,
  });
  for (const c of calls || []) {
    const to = digits(c.to || c.to_number);
    if (!to) continue;
    let b = buckets.get(to);
    if (!b) { b = emptyBucket(); buckets.set(to, b); }
    const ts = new Date(c.startTime || c.started_at || 0).getTime();
    const dur = Number(c.duration) || 0;
    if (ts >= monthStart) { b.monthCalls += 1; b.monthSec += dur; }
    if (ts >= todayStart) { b.todayCalls += 1; b.todaySec += dur; }
    // Avg-duration uses completed calls only — matches the aggregate card.
    if ((c.endReason || c.end_reason || c.endTime || c.ended_at) && dur) {
      b.durTotal += dur;
      b.durCount += 1;
    }
  }
  const lookupFor = (n) => buckets.get(digits(n.value)) || emptyBucket();
  const fmtDur = (s) => {
    if (!s) return '0s';
    const m = Math.floor(s / 60);
    const sec = Math.round(s % 60);
    return m ? `${m}m ${sec}s` : `${sec}s`;
  };
  // Compact "minutes used" — different shape than fmtDur because we use
  // it under a primary number, where space is tight and seconds-precision
  // adds noise. "0m" / "12m" / "3m 28s".
  const fmtMin = (s) => {
    if (!s) return '0m';
    const m = Math.floor(s / 60);
    const sec = Math.round(s % 60);
    if (m === 0) return `${sec}s`;
    return sec ? `${m}m ${sec}s` : `${m}m`;
  };

  const rows = numbers.map((n) => {
    const b = lookupFor(n);
    const total = Number(n.planMinutes ?? n.plan?.min ?? 0);
    const used  = Number(n.minutesUsedCycle ?? 0);
    const left  = Math.max(0, total - used);
    const ratio = total > 0 ? left / total : 0;
    return { n, b, total, used, left, ratio };
  });

  return (
    <div className="mt-3 rounded-2xl border border-slate-200 bg-white overflow-hidden">
      {/* Column headers — Today / Month cells stack "X calls" over "Ym
          used" so the customer reads attempts AND consumption at once. */}
      <div className="grid grid-cols-12 gap-3 px-5 py-3 border-b border-slate-100 bg-slate-50 text-[10px] uppercase tracking-wider font-semibold text-mute">
        <div className="col-span-3">Agent</div>
        <div className="col-span-3">Number</div>
        <div className="col-span-2">Minutes left</div>
        <div className="col-span-1 text-right">Today<div className="text-[9px] font-normal lowercase tracking-normal text-slate-400">calls · min</div></div>
        <div className="col-span-1 text-right">Month<div className="text-[9px] font-normal lowercase tracking-normal text-slate-400">calls · min</div></div>
        <div className="col-span-2 text-right">Avg duration</div>
      </div>
      {/* Rows — one per DID */}
      <div className="divide-y divide-slate-100">
        {rows.map(({ n, b, total, left, ratio }) => {
          const tone = left === 0
            ? 'bg-red-500'
            : ratio < 0.2
              ? 'bg-amber-500'
              : 'bg-emerald-500';
          const widthPct = total > 0 ? Math.max(2, 100 - ratio * 100) : 0;
          return (
            <div key={n.id} className="grid grid-cols-12 gap-3 px-5 py-3 items-center text-sm hover:bg-slate-50">
              <div className="col-span-3 min-w-0 truncate text-slate-900 font-medium">
                {(n.label && n.label.trim())
                  || n.agentName
                  || <span className="text-mute italic">not set</span>}
              </div>
              <div className="col-span-3 min-w-0 truncate text-xs text-slate-500">
                <span className="font-mono">{n.value}</span>
                {n.voice && <span className="ml-1.5 text-slate-400">({n.voice})</span>}
              </div>
              <div className="col-span-2">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-semibold text-slate-900">{Math.floor(left)}</span>
                  <span className="text-xs text-mute">/ {total}</span>
                </div>
                {total > 0 && (
                  <div className="mt-1 h-1.5 w-full bg-slate-100 rounded overflow-hidden">
                    <div className={`h-full ${tone}`} style={{ width: `${widthPct}%` }} />
                  </div>
                )}
              </div>
              <div className="col-span-1 text-right">
                <div className="font-semibold text-slate-900">{b.todayCalls}</div>
                <div className="text-[11px] text-mute">{fmtMin(b.todaySec)}</div>
              </div>
              <div className="col-span-1 text-right">
                <div className="font-semibold text-slate-900">{b.monthCalls}</div>
                <div className="text-[11px] text-mute">{fmtMin(b.monthSec)}</div>
              </div>
              <div className="col-span-2 text-right text-slate-700">{b.durCount ? fmtDur(b.durTotal / b.durCount) : '—'}</div>
            </div>
          );
        })}
      </div>
      {/* Footer totals — independent calc from `rows` so the table is
          self-consistent (sum of rows always equals the footer). */}
      <Totals rows={rows} ratePerMin={ratePerMin} />
    </div>
  );
}

function Totals({ rows, ratePerMin }) {
  const sum = rows.reduce((acc, r) => ({
    total: acc.total + r.total,
    left:  acc.left  + r.left,
    todayCalls: acc.todayCalls + r.b.todayCalls,
    todaySec:   acc.todaySec   + r.b.todaySec,
    monthCalls: acc.monthCalls + r.b.monthCalls,
    monthSec:   acc.monthSec   + r.b.monthSec,
    durTotal:   acc.durTotal   + r.b.durTotal,
    durCount:   acc.durCount   + r.b.durCount,
  }), { total: 0, left: 0, todayCalls: 0, todaySec: 0, monthCalls: 0, monthSec: 0, durTotal: 0, durCount: 0 });
  const fmtDur = (s) => {
    if (!s) return '0s';
    const m = Math.floor(s / 60);
    const sec = Math.round(s % 60);
    return m ? `${m}m ${sec}s` : `${sec}s`;
  };
  const fmtMin = (s) => {
    if (!s) return '0m';
    const m = Math.floor(s / 60);
    const sec = Math.round(s % 60);
    if (m === 0) return `${sec}s`;
    return sec ? `${m}m ${sec}s` : `${m}m`;
  };
  const usedAllNumbers = sum.total - sum.left;
  return (
    <div className="grid grid-cols-12 gap-3 px-5 py-3 bg-slate-50 border-t border-slate-100 items-center text-xs font-semibold">
      <div className="col-span-6 text-mute uppercase tracking-wider">Across all numbers</div>
      <div className="col-span-2 text-slate-900">
        {sum.left.toFixed(0)} / {sum.total}
        {ratePerMin > 0 && (
          <div className="text-mute font-normal text-[11px]">≈ ₹{Math.round(usedAllNumbers * ratePerMin).toLocaleString('en-IN')} used</div>
        )}
      </div>
      <div className="col-span-1 text-right">
        <div className="text-slate-900">{sum.todayCalls}</div>
        <div className="text-mute font-normal text-[11px]">{fmtMin(sum.todaySec)}</div>
      </div>
      <div className="col-span-1 text-right">
        <div className="text-slate-900">{sum.monthCalls}</div>
        <div className="text-mute font-normal text-[11px]">{fmtMin(sum.monthSec)}</div>
      </div>
      <div className="col-span-2 text-right text-slate-900">{sum.durCount ? fmtDur(sum.durTotal / sum.durCount) : '—'}</div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api.js';
import DateRangePicker, { todayRange } from '../../components/DateRangePicker.jsx';

const fmtDateTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  });
};

const fmtAmount = (amt, currency, symbol) => {
  const sym = symbol || (currency === 'USD' ? '$' : '₹');
  return currency === 'INR'
    ? `${sym}${Number(amt || 0).toLocaleString('en-IN')}`
    : `${sym}${Number(amt || 0).toFixed(2)}`;
};

const KIND_PILL = {
  'new-number-plan': 'bg-teal-100 text-teal-700',
  'plan-change':     'bg-sky-100 text-sky-700',
  'plan-restart':    'bg-amber-100 text-amber-700',
  'topup':           'bg-emerald-100 text-emerald-700',
  'save-card':       'bg-purple-100 text-purple-700',
  'signup':          'bg-fuchsia-100 text-fuchsia-700',
};
const kindCls = (k) => KIND_PILL[k] || 'bg-slate-200 text-slate-700';

const KIND_LABEL = {
  'new-number-plan': 'New plan + DID',
  'plan-change':     'Plan change',
  'plan-restart':    'Plan restart',
  'topup':           'Wallet top-up',
  'save-card':       'Card saved',
  'signup':          'Signup',
};

const PROVIDER_PILL = {
  razorpay: 'bg-blue-100 text-blue-700',
  stripe:   'bg-violet-100 text-violet-700',
};
const providerCls = (p) => PROVIDER_PILL[p] || 'bg-slate-100 text-slate-700';

// =============================================================================
// Customer Transactions — every payment THIS customer has made on the
// platform, scoped server-side to user_id = req.user.id. Mirrors the
// admin / reseller transaction pages so the experience is consistent
// across tiers.
// =============================================================================
export default function Transactions() {
  const [data, setData]   = useState(null);
  const [err, setErr]     = useState('');
  const [loading, setLoading] = useState(true);
  const [{ from, to }, setRange] = useState(() => todayRange());
  const [search, setSearch]     = useState('');
  const [kindFilter, setKindFilter] = useState('all');

  const load = async () => {
    setLoading(true); setErr('');
    try {
      const params = new URLSearchParams({ limit: '500' });
      if (from) params.set('from', from);
      if (to)   params.set('to',   to);
      const r = await api(`/api/me/transactions?${params}`);
      setData(r);
    } catch (e) {
      setErr(e.message || 'Could not load transactions');
      setData({ transactions: [] });
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, [from, to]);

  const all = data?.transactions || [];
  const kinds = useMemo(() => [...new Set(all.map((t) => t.kind).filter(Boolean))].sort(), [all]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((t) => {
      if (kindFilter !== 'all' && t.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        (t.description || '').toLowerCase().includes(q) ||
        (t.externalRef || '').toLowerCase().includes(q) ||
        (t.number      || '').includes(q)
      );
    });
  }, [all, kindFilter, search]);

  // Totals broken out by currency so we don't mix ₹ + $ on accounts that
  // somehow have both (multi-portal customers in the future).
  const totals = useMemo(() => {
    let inr = 0, usd = 0, n = 0;
    for (const t of filtered) {
      n += 1;
      if (t.currency === 'USD') usd += t.amount; else inr += t.amount;
    }
    return { inr, usd, count: n };
  }, [filtered]);

  return (
    <div>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">💰 Transactions</h1>
          <p className="text-mute text-sm mt-1">
            Every payment from this account — plan purchases, plan changes, restarts, and wallet top-ups.
          </p>
        </div>
        <button className="btn-ghost text-sm" onClick={load} disabled={loading}>
          {loading ? 'Loading…' : '↻ Refresh'}
        </button>
      </div>

      {err && (
        <div className="mt-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
          ⚠ {err}
        </div>
      )}

      {/* ===== KPI STRIP ================================================== */}
      <div className="mt-6 grid sm:grid-cols-3 gap-3">
        <div className="form-card">
          <div className="text-xs text-mute uppercase tracking-wider font-semibold">Transactions</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{totals.count.toLocaleString('en-IN')}</div>
        </div>
        <div className="form-card">
          <div className="text-xs text-mute uppercase tracking-wider font-semibold">Total paid</div>
          <div className="mt-1 text-2xl font-bold text-teal-700">
            {totals.inr > 0 && `₹${totals.inr.toLocaleString('en-IN')}`}
            {totals.inr > 0 && totals.usd > 0 && ' · '}
            {totals.usd > 0 && `$${totals.usd.toFixed(2)}`}
            {totals.inr === 0 && totals.usd === 0 && '—'}
          </div>
          <div className="text-[11px] text-mute mt-0.5">
            via {data?.paymentProvider ? data.paymentProvider[0].toUpperCase() + data.paymentProvider.slice(1) : 'Razorpay'}
          </div>
        </div>
        <div className="form-card">
          <div className="text-xs text-mute uppercase tracking-wider font-semibold">Portal</div>
          <div className="mt-1 text-2xl font-bold text-sky-600 font-mono">{data?.portal || '—'}</div>
        </div>
      </div>

      {/* ===== FILTER BAR ================================================ */}
      <div className="mt-6 form-card">
        <DateRangePicker from={from} to={to} onChange={(r) => setRange(r)} className="mb-4" />
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="field-label">Kind</label>
            <select className="input text-sm py-1.5" value={kindFilter} onChange={(e) => setKindFilter(e.target.value)}>
              <option value="all">All kinds ({all.length})</option>
              {kinds.map((k) => {
                const c = all.filter((t) => t.kind === k).length;
                return <option key={k} value={k}>{KIND_LABEL[k] || k} · {c}</option>;
              })}
            </select>
          </div>
          <div>
            <label className="field-label">Search</label>
            <input
              type="search"
              className="input text-sm py-1.5"
              placeholder="description, ref, phone…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* ===== TABLE ===================================================== */}
      <div className="mt-6 form-card p-0 overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Kind</th>
              <th>Description</th>
              <th className="text-right">Amount</th>
              <th>Status</th>
              <th>Provider</th>
              <th>Ref</th>
            </tr>
          </thead>
          <tbody>
            {data === null && (
              <tr><td colSpan={7} className="text-center text-mute py-6">Loading…</td></tr>
            )}
            {data && filtered.length === 0 && (
              <tr><td colSpan={7} className="text-center text-mute py-6">
                {all.length === 0
                  ? "No transactions in this date range yet."
                  : "No transactions match the current filters."}
              </td></tr>
            )}
            {filtered.map((t) => (
              <tr key={t.id}>
                <td className="text-xs text-mute whitespace-nowrap">{fmtDateTime(t.createdAt)}</td>
                <td>
                  <span className={`pill text-[10px] uppercase tracking-wider font-semibold ${kindCls(t.kind)}`}>
                    {KIND_LABEL[t.kind] || t.kind}
                  </span>
                </td>
                <td className="text-xs text-slate-700 max-w-md truncate" title={t.description}>{t.description || '—'}</td>
                <td className="text-right whitespace-nowrap font-semibold text-slate-900">
                  {t.amount ? fmtAmount(t.amount, t.currency, t.currencySymbol) : '—'}
                </td>
                <td>
                  <span className={`pill text-[10px] uppercase tracking-wider ${
                    /success/i.test(t.status) ? 'bg-green-100 text-green-700'
                    : /fail/i.test(t.status) ? 'bg-red-100 text-red-700'
                    : 'bg-amber-100 text-amber-700'
                  }`}>
                    {t.status}
                  </span>
                </td>
                <td>
                  <span className={`pill text-[10px] uppercase tracking-wider font-semibold ${providerCls(t.paymentProvider)}`}>
                    {t.paymentProvider}
                  </span>
                </td>
                <td className="font-mono text-[11px] text-mute" title={t.externalRef || ''}>
                  {t.externalRef ? t.externalRef.slice(0, 18) + (t.externalRef.length > 18 ? '…' : '') : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-3 text-xs text-mute text-right">
        Showing {filtered.length} of {all.length} transactions
      </div>
    </div>
  );
}

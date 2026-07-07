import { useEffect, useMemo, useState, useCallback } from 'react';
import { api } from '../../api.js';

// =============================================================================
// Tickets + local-officer routing — the RTO deployment's live surface.
//
//   • Tickets tab   — complaints/requests the AI agent raised from caller
//                     reports (POST /api/agent/tickets). Status is editable
//                     here (PATCH /api/tickets/:id); on the caller's next call
//                     the agent looks them up and continues from that status.
//   • Officers tab  — the real RTO people who cover each location. When a
//                     caller asks for a human, the agent looks up the officer
//                     for that location (GET /api/agent/officer/lookup) and
//                     transfers the call to their phone.
// =============================================================================

const STATUS = {
  open:        { label: 'Open',        cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
  in_progress: { label: 'In progress', cls: 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300' },
  resolved:    { label: 'Resolved',    cls: 'bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300' },
  closed:      { label: 'Closed',      cls: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300' },
};
const STATUS_KEYS = ['open', 'in_progress', 'resolved', 'closed'];

const fmtDate = (d) => {
  const z = new Date(d);
  return isNaN(z.getTime()) ? '—'
    : z.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) +
      ', ' + z.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
};

// =============================================================================
export default function Tickets() {
  const [view, setView] = useState('tickets'); // 'tickets' | 'officers'
  return (
    <div>
      <div className="flex items-center gap-2 mb-5">
        {[['tickets', '🎫 Tickets'], ['officers', '👮 Local officers']].map(([k, label]) => (
          <button
            key={k}
            onClick={() => setView(k)}
            className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition ${
              view === k
                ? 'bg-sky-600 text-white'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {view === 'tickets' ? <TicketsView /> : <OfficersView />}
    </div>
  );
}

// ---- Tickets ----------------------------------------------------------------
function TicketsView() {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [savingId, setSavingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try {
      const r = await api('/api/tickets');
      setTickets(Array.isArray(r?.tickets) ? r.tickets : []);
    } catch (e) { setErr(e.message || 'Failed to load tickets'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const changeStatus = async (t, status) => {
    setSavingId(t.id);
    try {
      const r = await api(`/api/tickets/${t.id}`, { method: 'PATCH', body: { status } });
      setTickets((prev) => prev.map((x) => (x.id === t.id ? r.ticket : x)));
    } catch (e) { alert(e.message || 'Update failed'); }
    finally { setSavingId(null); }
  };

  const counts = useMemo(() => {
    const c = { total: tickets.length, open: 0, in_progress: 0, resolved: 0, closed: 0 };
    tickets.forEach((t) => { if (c[t.status] !== undefined) c[t.status] += 1; });
    return c;
  }, [tickets]);

  const rows = useMemo(() => {
    const qq = query.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!qq) return true;
      return [t.ticketNo, t.callerName, t.callerPhone, t.description, t.subject, t.vehicleNumber, t.location, t.category]
        .some((v) => String(v || '').toLowerCase().includes(qq));
    });
  }, [tickets, query, statusFilter]);

  return (
    <div>
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">🎫 Tickets</h1>
          <p className="text-mute">
            Complaints &amp; requests your AI agent raised from caller reports.
            {' '}· <span className="text-amber-600 dark:text-amber-400 font-semibold">{counts.open} open</span>
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, phone, vehicle, issue…" className="input text-sm w-64 max-w-full" />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input text-sm">
            <option value="all">All statuses</option>
            {STATUS_KEYS.map((k) => <option key={k} value={k}>{STATUS[k].label}</option>)}
          </select>
          <button onClick={load} className="btn-ghost text-sm">↻ Refresh</button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { k: 'total', label: 'Total tickets', val: counts.total },
          { k: 'open', label: 'Open', val: counts.open },
          { k: 'in_progress', label: 'In progress', val: counts.in_progress },
          { k: 'resolved', label: 'Resolved', val: counts.resolved },
        ].map((s) => (
          <div key={s.k} className="form-card">
            <div className="text-xs uppercase tracking-wider text-mute font-semibold">{s.label}</div>
            <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{s.val}</div>
          </div>
        ))}
      </div>

      {err && <div className="mt-4 text-sm text-red-600 dark:text-red-400">{err}</div>}

      <div className="mt-6 form-card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-mute border-b border-slate-100 dark:border-slate-800">
                <th className="px-4 py-3 font-semibold">Ticket #</th>
                <th className="px-4 py-3 font-semibold">Raised on</th>
                <th className="px-4 py-3 font-semibold">Caller</th>
                <th className="px-4 py-3 font-semibold">Phone</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Issue</th>
                <th className="px-4 py-3 font-semibold">Vehicle</th>
                <th className="px-4 py-3 font-semibold">Location</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id} className="border-b border-slate-50 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">{t.ticketNo}</td>
                  <td className="px-4 py-3 text-mute whitespace-nowrap">{fmtDate(t.createdAt)}</td>
                  <td className="px-4 py-3 text-slate-900 dark:text-slate-100 whitespace-nowrap">{t.callerName || '—'}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <a href={`tel:${String(t.callerPhone || '').replace(/\s+/g, '')}`} className="text-sky-600 dark:text-sky-400 hover:underline font-mono">{t.callerPhone || '—'}</a>
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">{t.category || '—'}</td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300 max-w-xs">{t.subject ? <b className="font-semibold">{t.subject}. </b> : ''}{t.description}</td>
                  <td className="px-4 py-3 font-mono whitespace-nowrap text-slate-700 dark:text-slate-300">{t.vehicleNumber || '—'}</td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300 max-w-xs">{t.location || '—'}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <select
                      value={t.status}
                      disabled={savingId === t.id}
                      onChange={(e) => changeStatus(t, e.target.value)}
                      className={`pill text-xs border-0 cursor-pointer ${(STATUS[t.status] || STATUS.open).cls}`}
                    >
                      {STATUS_KEYS.map((k) => <option key={k} value={k}>{STATUS[k].label}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
              {!loading && rows.length === 0 && (
                <tr><td colSpan={9} className="px-4 py-10 text-center">
                  <div className="text-4xl mb-2">📭</div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">No tickets yet</div>
                  <div className="text-sm text-mute mt-1">Tickets your AI agent raises on calls will appear here.</div>
                </td></tr>
              )}
              {loading && (
                <tr><td colSpan={9} className="px-4 py-10 text-center text-mute">Loading tickets…</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ---- Officers ---------------------------------------------------------------
const EMPTY_OFFICER = { name: '', phone: '', email: '', country: 'IN', region: '', city: '', rtaCode: '', languages: '', priority: 100, active: true };

function OfficersView() {
  const [officers, setOfficers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [form, setForm] = useState(EMPTY_OFFICER);
  const [editId, setEditId] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try {
      const r = await api('/api/officers');
      setOfficers(Array.isArray(r?.officers) ? r.officers : []);
    } catch (e) { setErr(e.message || 'Failed to load officers'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const resetForm = () => { setForm(EMPTY_OFFICER); setEditId(null); };

  const save = async () => {
    if (!form.name && !form.phone) { alert('Name or phone is required'); return; }
    setSaving(true);
    try {
      if (editId) {
        const r = await api(`/api/officers/${editId}`, { method: 'PATCH', body: form });
        setOfficers((prev) => prev.map((o) => (o.id === editId ? r.officer : o)));
      } else {
        const r = await api('/api/officers', { method: 'POST', body: form });
        setOfficers((prev) => [...prev, r.officer]);
      }
      resetForm();
    } catch (e) { alert(e.message || 'Save failed'); }
    finally { setSaving(false); }
  };

  const edit = (o) => { setEditId(o.id); setForm({ ...EMPTY_OFFICER, ...o }); };
  const remove = async (o) => {
    if (!confirm(`Remove ${o.name || o.phone}?`)) return;
    try { await api(`/api/officers/${o.id}`, { method: 'DELETE' }); setOfficers((prev) => prev.filter((x) => x.id !== o.id)); }
    catch (e) { alert(e.message || 'Delete failed'); }
  };

  return (
    <div>
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">👮 Local RTO officers</h1>
          <p className="text-mute">The real people the AI agent transfers callers to, matched by location.</p>
        </div>
        <button onClick={load} className="btn-ghost text-sm">↻ Refresh</button>
      </div>

      {err && <div className="mt-4 text-sm text-red-600 dark:text-red-400">{err}</div>}

      {/* form */}
      <div className="mt-5 form-card">
        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">{editId ? 'Edit officer' : 'Add an officer'}</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <Field label="Name"><input className="input" value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Officer name" /></Field>
          <Field label="Phone (transfer target)"><input className="input font-mono" value={form.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="+9140…" /></Field>
          <Field label="Email"><input className="input" value={form.email} onChange={(e) => set({ email: e.target.value })} placeholder="optional" /></Field>
          <Field label="City"><input className="input" value={form.city} onChange={(e) => set({ city: e.target.value })} placeholder="Hyderabad" /></Field>
          <Field label="Region / State"><input className="input" value={form.region} onChange={(e) => set({ region: e.target.value })} placeholder="Telangana" /></Field>
          <Field label="Country"><input className="input" value={form.country} onChange={(e) => set({ country: e.target.value })} placeholder="IN" /></Field>
          <Field label="RTA code"><input className="input" value={form.rtaCode} onChange={(e) => set({ rtaCode: e.target.value })} placeholder="TS-09" /></Field>
          <Field label="Languages"><input className="input" value={form.languages} onChange={(e) => set({ languages: e.target.value })} placeholder="te,hi,en" /></Field>
          <Field label="Priority (lower = preferred)"><input type="number" className="input" value={form.priority} onChange={(e) => set({ priority: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 mt-6">
            <input type="checkbox" checked={form.active} onChange={(e) => set({ active: e.target.checked })} /> Active
          </label>
        </div>
        <div className="mt-4 flex gap-2">
          <button onClick={save} disabled={saving} className="btn-primary text-sm">{saving ? 'Saving…' : editId ? 'Save changes' : 'Add officer'}</button>
          {editId && <button onClick={resetForm} className="btn-ghost text-sm">Cancel</button>}
        </div>
      </div>

      {/* list */}
      <div className="mt-6 form-card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-mute border-b border-slate-100 dark:border-slate-800">
                <th className="px-4 py-3 font-semibold">Name</th>
                <th className="px-4 py-3 font-semibold">Phone</th>
                <th className="px-4 py-3 font-semibold">City</th>
                <th className="px-4 py-3 font-semibold">Region</th>
                <th className="px-4 py-3 font-semibold">Country</th>
                <th className="px-4 py-3 font-semibold">Languages</th>
                <th className="px-4 py-3 font-semibold">Priority</th>
                <th className="px-4 py-3 font-semibold">Active</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {officers.map((o) => (
                <tr key={o.id} className="border-b border-slate-50 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                  <td className="px-4 py-3 text-slate-900 dark:text-slate-100 whitespace-nowrap">{o.name || '—'}</td>
                  <td className="px-4 py-3 font-mono whitespace-nowrap"><a href={`tel:${String(o.phone || '').replace(/\s+/g, '')}`} className="text-sky-600 dark:text-sky-400 hover:underline">{o.phone || '—'}</a></td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">{o.city || '—'}</td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">{o.region || '—'}</td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">{o.country || '—'}</td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">{o.languages || '—'}</td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">{o.priority}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{o.active ? '✅' : '—'}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-right">
                    <button onClick={() => edit(o)} className="text-sky-600 dark:text-sky-400 hover:underline mr-3">Edit</button>
                    <button onClick={() => remove(o)} className="text-red-600 dark:text-red-400 hover:underline">Delete</button>
                  </td>
                </tr>
              ))}
              {!loading && officers.length === 0 && (
                <tr><td colSpan={9} className="px-4 py-10 text-center">
                  <div className="text-4xl mb-2">👮</div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">No officers yet</div>
                  <div className="text-sm text-mute mt-1">Add the RTO people who should take transferred calls per location.</div>
                </td></tr>
              )}
              {loading && <tr><td colSpan={9} className="px-4 py-10 text-center text-mute">Loading…</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const Field = ({ label, children }) => (
  <label className="block">
    <div className="text-xs uppercase tracking-wider text-mute font-semibold mb-1">{label}</div>
    {children}
  </label>
);

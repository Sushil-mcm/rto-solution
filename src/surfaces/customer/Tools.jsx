import { useEffect, useState } from 'react';
import { api } from '../../api.js';

// =============================================================================
// Tools — per-agent integrations the customer can configure that map directly
// to MCP tool calls on dashboard.9278.io. Today: blind-transfer number. More
// tools (knowledge-base search, calendar booking overrides, custom webhooks)
// can be added as siblings as we expose them.
// =============================================================================
// Matches the KbAgent flow — the dashboard takes around 2 minutes to
// re-sync the agent after we write a new tool config. We surface the wait
// to the customer BEFORE the API call so they understand a test call
// placed immediately may still hit the old version.
const PROPAGATION_SECONDS = 120;

export default function Tools() {
  const [numbers, setNumbers] = useState(null);
  const [err, setErr]         = useState('');
  const [loading, setLoading] = useState(true);
  // Which agent's tools panel is open. We key on numeric id (the DID row's
  // primary key) rather than agentId because the same agentId can theoretically
  // appear on two DIDs and `id` is always unique.
  const [selectedId, setSelectedId] = useState(null);

  // Two-step save flow shared by both tool rows:
  //   • requestSave(req)  — opens the confirmation modal
  //   • confirmSave()     — runs req.apply() and starts the propagation countdown
  //   • cancelSave()      — dismisses with no API call
  // The shape of `req` is { kind, summary, agentName, apply }; `apply` is
  // the row's actual async API-call closure.
  const [pendingSave, setPendingSave] = useState(null);
  const [propagating, setPropagating] = useState(null);

  // Tick the propagation countdown once per second; clears itself at zero.
  useEffect(() => {
    if (!propagating || propagating.secondsLeft <= 0) return;
    const t = setInterval(() => {
      setPropagating((p) => {
        if (!p) return p;
        const next = p.secondsLeft - 1;
        if (next <= 0) return null;
        return { ...p, secondsLeft: next };
      });
    }, 1000);
    return () => clearInterval(t);
  }, [propagating]);

  const requestSave = (req) => setPendingSave(req);
  const cancelSave  = () => setPendingSave(null);
  const confirmSave = async () => {
    if (!pendingSave) return;
    const { apply, agentName, kind } = pendingSave;
    setPendingSave(null);
    setPropagating({
      kind,
      agentName,
      secondsLeft: PROPAGATION_SECONDS,
      totalSeconds: PROPAGATION_SECONDS,
    });
    try {
      await apply();
    } catch {
      // Row surfaces its own error message; nothing to do here.
    }
  };

  const propagationLocked = !!propagating && propagating.secondsLeft > 0;

  const load = async () => {
    setLoading(true); setErr('');
    try {
      const r = await api('/api/numbers');
      setNumbers(r.numbers || []);
    } catch (e) {
      setErr(e.message || 'Could not load agents');
      setNumbers([]);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const usable = (numbers || []).filter((n) => n.agentId);
  const selected = usable.find((n) => n.id === selectedId) || null;

  return (
    <div>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">🛠 Tools</h1>
          <p className="text-mute text-sm mt-1">
            Pick a plan / number below, then configure its tools — call transfer, booking notifications, more soon. Changes take effect on the next call (no restart needed).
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

      {/* === PLAN / NUMBER PICKER ======================================= */}
      <div className="mt-6">
        <div className="text-xs uppercase tracking-wider text-mute font-semibold mb-2">
          📱 Your plans &amp; numbers
        </div>

        {numbers === null && (
          <div className="form-card text-center text-mute text-sm">Loading agents…</div>
        )}
        {numbers && usable.length === 0 && (
          <div className="form-card text-center text-mute text-sm">
            No agents yet. Add a number from the Numbers tab.
          </div>
        )}

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {usable.map((n) => {
            const isActive = selected?.id === n.id;
            const displayName = (n.label && n.label.trim())
                             || (n.agentName && n.agentName.trim())
                             || n.value
                             || 'Agent';
            const planLabel = n.plan?.label || n.plan?.id || null;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => setSelectedId(isActive ? null : n.id)}
                className={
                  'text-left form-card transition-all ' +
                  (isActive
                    ? 'ring-2 ring-sky-400 border-sky-400 bg-sky-50/40'
                    : 'hover:border-sky-300 hover:shadow-sm cursor-pointer')
                }
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {displayName}
                    </div>
                    <div className="mt-0.5 text-xs font-mono text-sky-600">{n.value}</div>
                    {n.agentSlug && (
                      <div className="mt-0.5 text-[11px] font-mono text-mute truncate">{n.agentSlug}</div>
                    )}
                  </div>
                  <span className={
                    'text-lg select-none ' +
                    (isActive ? 'text-sky-500' : 'text-slate-300')
                  }>
                    {isActive ? '▾' : '▸'}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                  {planLabel && (
                    <span className="pill text-[9px] uppercase tracking-wider bg-slate-100 text-slate-700 font-semibold">
                      {planLabel}
                    </span>
                  )}
                  <span className={
                    'pill text-[9px] uppercase tracking-wider font-semibold ' +
                    (isActive
                      ? 'bg-sky-500 text-white'
                      : 'bg-emerald-100 text-emerald-700')
                  }>
                    {isActive ? 'editing' : 'configure'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* === TOOL CONFIG PANEL — only renders for the selected agent ==== */}
      {selected && (
        <div className="mt-8 border-t border-slate-200 pt-6">
          <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
            <div>
              <div className="text-xs uppercase tracking-wider text-mute font-semibold">
                Configuring
              </div>
              <div className="text-base font-semibold text-slate-900">
                {(selected.label && selected.label.trim())
                  || (selected.agentName && selected.agentName.trim())
                  || selected.value}
                <span className="ml-2 text-xs font-mono text-mute">{selected.value}</span>
              </div>
            </div>
            <button
              type="button"
              className="btn-ghost text-sm"
              onClick={() => setSelectedId(null)}
            >
              ✕ Close
            </button>
          </div>

          <div className="text-xs uppercase tracking-wider text-mute font-semibold mb-2">
            📞 Blind transfer
          </div>
          <TransferRow
            number={selected}
            onSaved={load}
            requestSave={requestSave}
            propagationLocked={propagationLocked}
          />

          <div className="text-xs uppercase tracking-wider text-mute font-semibold mb-2 mt-6">
            ✉️ Booking notifications
          </div>
          <NotifyRow
            number={selected}
            onSaved={load}
            requestSave={requestSave}
            propagationLocked={propagationLocked}
          />
        </div>
      )}

      {!selected && numbers && usable.length > 0 && (
        <div className="mt-6 text-xs text-mute italic">
          ↑ Tap a card above to configure its tools.
        </div>
      )}

      {/* === PROPAGATION COUNTDOWN BANNER =============================== */}
      {propagating && (
        <div className="fixed bottom-4 right-4 z-40 max-w-sm rounded-xl border border-sky-300 bg-sky-50 dark:bg-sky-950/40 dark:border-sky-700 shadow-lg px-4 py-3">
          <div className="flex items-start gap-3">
            <span className="text-xl shrink-0">⏱️</span>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-sky-900 dark:text-sky-100">
                Syncing — {Math.floor(propagating.secondsLeft / 60)}:
                {String(propagating.secondsLeft % 60).padStart(2, '0')} left
              </div>
              <div className="mt-0.5 text-xs text-sky-800/80 dark:text-sky-200/80 leading-snug">
                Your change is propagating to the dashboard. Avoid test calls
                {propagating.agentName ? <> to <span className="font-mono">{propagating.agentName}</span></> : null} until the countdown finishes.
              </div>
            </div>
          </div>
          <div className="mt-2 h-1 w-full bg-sky-200 dark:bg-sky-900 rounded overflow-hidden">
            <div
              className="h-full bg-sky-500 transition-all duration-1000 ease-linear"
              style={{ width: `${100 - (propagating.secondsLeft / propagating.totalSeconds) * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* === SAVE-CONFIRMATION MODAL ==================================== */}
      {pendingSave && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm px-4">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6">
            <div className="flex items-start gap-3">
              <span className="text-3xl shrink-0">⏱️</span>
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Allow up to 2 minutes for changes to go live
                </h2>
                <p className="mt-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  After you save, the dashboard needs around <strong>2 minutes</strong>{' '}
                  to update {pendingSave.kind === 'transfer'
                    ? 'your call-transfer routing'
                    : 'your booking-notification target'}{' '}
                  and restart your agent. Please don&apos;t place a test call
                  {pendingSave.agentName
                    ? <> to <span className="font-mono">{pendingSave.agentName}</span></>
                    : null}{' '}
                  before the countdown finishes — calls placed earlier may still
                  hit the previous version.
                </p>
                {pendingSave.summary && (
                  <div className="mt-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded px-3 py-2 text-slate-700 dark:text-slate-300">
                    {pendingSave.summary}
                  </div>
                )}
                <p className="mt-3 text-xs text-mute">
                  Click <strong>Proceed</strong> to save and start the 2-minute window now.
                </p>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button onClick={cancelSave} className="btn-ghost text-sm py-2 px-4">
                Cancel
              </button>
              <button onClick={confirmSave} className="btn-teal text-sm py-2 px-4" autoFocus>
                Proceed → start 2-minute window
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// One row = one agent. Lazy-loads its current transfer number on mount via
// /api/agents/:agentId/transfer-number. Save fires POST to the same path.
// -----------------------------------------------------------------------------
// Mode is always "bridge" — the only mode this portal supports for blind
// transfer. The UI no longer surfaces the chooser; we send the literal
// value on every save so the dashboard's transfer_mode column stays in
// the right state even if it had been switched to "cold" via the
// dashboard directly.
const TRANSFER_MODE = 'bridge';

// Strip an India country-code prefix from a phone number and return just
// the local digits. Used both to display existing values in the input
// (the +91 badge sits beside the digits, not inside the field) AND to
// auto-clean copy-pasted numbers with the prefix.
const stripIndiaPrefix = (raw) => {
  const d = String(raw || '').replace(/\D+/g, '');
  if (d.length === 12 && d.startsWith('91')) return d.slice(2);
  return d;
};

// Reusable on/off switch for the top-right corner of each tool card. Shows
// the current state and runs the caller-supplied onChange with the new
// boolean. While the request is in-flight the switch dims & disables itself.
function ToolToggle({ enabled, busy, onChange, disabledReason }) {
  const disabled = busy || !!disabledReason;
  return (
    <button
      type="button"
      disabled={disabled}
      title={disabledReason || (enabled ? 'Click to disable this tool' : 'Click to enable this tool')}
      onClick={() => !disabled && onChange(!enabled)}
      className={
        'inline-flex items-center gap-2 px-2.5 py-1 rounded-full border text-[11px] font-semibold uppercase tracking-wider transition-colors ' +
        (enabled
          ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
          : 'bg-slate-100 border-slate-300 text-slate-500 hover:bg-slate-200') +
        (disabled ? ' opacity-60 cursor-not-allowed' : ' cursor-pointer')
      }
    >
      <span
        className={
          'relative inline-block w-7 h-4 rounded-full transition-colors ' +
          (enabled ? 'bg-emerald-500' : 'bg-slate-400')
        }
      >
        <span
          className={
            'absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ' +
            (enabled ? 'left-3.5' : 'left-0.5')
          }
        />
      </span>
      {busy ? '…' : enabled ? 'On' : 'Off'}
    </button>
  );
}

function TransferRow({ number, onSaved, requestSave, propagationLocked }) {
  const [current, setCurrent] = useState(null);  // null = unknown, {} = empty, {transferNumber}
  const [draftNumber, setDraftNumber]   = useState('');
  const [draftLabel, setDraftLabel]     = useState('');
  const [busy, setBusy]   = useState(false);
  const [toggling, setToggling] = useState(false);
  const [err, setErr]     = useState('');
  const [savedAt, setSavedAt] = useState(null);

  const enabled = current?.blindTransferEnabled !== false;
  const hasNumber = !!(current?.transferNumber);
  const toggleEnabled = async (next) => {
    setToggling(true); setErr('');
    try {
      const r = await api(`/api/agents/${encodeURIComponent(number.agentId)}/transfer-number/toggle`, {
        method: 'POST',
        body: { enabled: next },
      });
      if (r?.ok) {
        setCurrent({ ...(current || {}), blindTransferEnabled: r.enabled });
        onSaved?.();
      } else {
        setErr('Server did not confirm the toggle');
      }
    } catch (e) {
      setErr(e.message || 'Could not toggle blind transfer');
    } finally {
      setToggling(false);
    }
  };

  const displayName = (number.label && number.label.trim())
                   || (number.agentName && number.agentName.trim())
                   || number.value
                   || '';

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await api(`/api/agents/${encodeURIComponent(number.agentId)}/transfer-number`);
        if (cancelled) return;
        setCurrent(r || {});
        // Strip the +91 prefix when populating the input — the badge to
        // the left already shows +91, the input is for local digits only.
        setDraftNumber(stripIndiaPrefix(r?.transferNumber || ''));
        setDraftLabel(r?.destinationName || '');
      } catch {
        if (!cancelled) setCurrent({});
      }
    })();
    return () => { cancelled = true; };
  }, [number.agentId]);

  // Open the confirmation modal — the actual POST runs inside `apply`,
  // which the parent invokes after the user clicks Proceed. This keeps the
  // 2-minute propagation explainer in front of the customer BEFORE the
  // write hits the dashboard, matching the KbAgent flow.
  const save = () => {
    if (!requestSave) return;
    const localDigits = stripIndiaPrefix(draftNumber);
    const labelText   = draftLabel.trim();
    const apply = async () => {
      setBusy(true); setErr('');
      try {
        const body = { number: localDigits, transferMode: TRANSFER_MODE };
        if (labelText) body.destinationName = labelText;
        const r = await api(`/api/agents/${encodeURIComponent(number.agentId)}/transfer-number`, {
          method: 'POST',
          body,
        });
        if (r?.ok) {
          setSavedAt(new Date());
          setCurrent({
            transferNumber: r.transferNumber,
            destinationName: labelText || null,
            transferMode: TRANSFER_MODE,
            blindTransferEnabled: r.blindTransferEnabled,
          });
          onSaved?.();
        } else {
          setErr('Server did not confirm the save');
        }
      } catch (e) {
        setErr(e.message || 'Could not save transfer number');
        throw e;
      } finally {
        setBusy(false);
      }
    };
    requestSave({
      kind: 'transfer',
      agentName: number.value || number.agentSlug || null,
      summary: `Routing transfers to +91 ${localDigits}${labelText ? ` · ${labelText}` : ''}`,
      apply,
    });
  };

  const dirty = (draftNumber || '') !== (current?.transferNumber || '')
             || (draftLabel  || '') !== (current?.destinationName || '');

  return (
    <div className="form-card">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-slate-900">{displayName}</div>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-mute">
            <span className="font-mono text-sky-600">{number.value}</span>
            {number.agentSlug && <><span>·</span><span className="font-mono">{number.agentSlug}</span></>}
          </div>
        </div>
        <div className="flex items-center gap-3">
          {savedAt && (
            <span className="text-xs text-emerald-700">✓ saved {savedAt.toLocaleTimeString()}</span>
          )}
          <ToolToggle
            enabled={enabled}
            busy={toggling}
            disabledReason={!hasNumber ? 'Save a number below before enabling' : null}
            onChange={toggleEnabled}
          />
        </div>
      </div>

      <div className="mt-3 grid sm:grid-cols-2 gap-2">
        <div>
          <label className="field-label">Transfer number</label>
          {/* Fixed +91 badge sits on the LEFT of the input, the customer
              only types the 10-digit local number. We strip any 91/+91
              prefix the customer might paste in by accident so the
              stored value always stays in the same format. */}
          <div className="flex items-stretch rounded-lg overflow-hidden border border-slate-200 focus-within:border-sky-400 focus-within:ring-2 focus-within:ring-sky-100">
            <span className="px-3 flex items-center text-sm font-mono text-slate-600 bg-slate-100 border-r border-slate-200 select-none">
              +91
            </span>
            <input
              className="flex-1 px-3 py-2 text-sm font-mono outline-none bg-white"
              value={draftNumber}
              onChange={(e) => setDraftNumber(stripIndiaPrefix(e.target.value))}
              placeholder="10-digit number — avoid 91 or +91 prefix"
              inputMode="numeric"
              maxLength={10}
            />
          </div>
        </div>
        <div>
          <label className="field-label">Destination label (optional)</label>
          <input
            className="input text-sm"
            value={draftLabel}
            onChange={(e) => setDraftLabel(e.target.value)}
            placeholder="e.g. Manager, Sales lead"
          />
        </div>
      </div>

      {err && (
        <div className="mt-3 text-xs text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
          ⚠ {err}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-2 flex-wrap">
        <div className="text-[11px] text-mute">
          {current?.transferNumber
            ? <>Currently routing transfers to <span className="font-mono">{current.transferNumber}</span></>
            : 'No per-agent transfer number set — falls back to platform default.'}
        </div>
        <button
          className="btn-teal text-sm"
          disabled={busy || !draftNumber.trim() || !dirty || propagationLocked}
          title={propagationLocked ? 'A previous save is still propagating — wait for the countdown to finish.' : undefined}
          onClick={save}
        >
          {busy ? 'Saving…' : propagationLocked ? '⏱️ Syncing — please wait' : '💾 Save transfer number'}
        </button>
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// One row = one agent. Reads/writes the agent's notification target via
// /api/agents/:agentId/notify, which wraps the dashboard's MCP
// set_agent_notify / get_agent_notify tools.
// -----------------------------------------------------------------------------
function NotifyRow({ number, onSaved, requestSave, propagationLocked }) {
  const [current, setCurrent]     = useState(null);
  const [draftEmail, setDraftEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [err, setErr]   = useState('');
  const [savedAt, setSavedAt] = useState(null);

  const enabled = !!(current?.email);
  const toggleEnabled = async (next) => {
    setToggling(true); setErr('');
    try {
      if (next === true) {
        // Re-enable path: the customer needs to enter an email and Save
        // below. The toggle alone can't enable because there's no email
        // for the dashboard to deliver to.
        setErr('Enter an email below and click Save to enable notifications.');
        return;
      }
      const r = await api(`/api/agents/${encodeURIComponent(number.agentId)}/notify/toggle`, {
        method: 'POST',
        body: { enabled: false },
      });
      if (r?.ok) {
        setCurrent({ email: null, agentName: current?.agentName || null });
        setDraftEmail('');
        onSaved?.();
      } else {
        setErr('Server did not confirm the toggle');
      }
    } catch (e) {
      setErr(e.message || 'Could not toggle notifications');
    } finally {
      setToggling(false);
    }
  };

  const displayName = (number.label && number.label.trim())
                   || (number.agentName && number.agentName.trim())
                   || number.value
                   || '';

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await api(`/api/agents/${encodeURIComponent(number.agentId)}/notify`);
        if (cancelled) return;
        setCurrent(r || {});
        setDraftEmail(r?.email || '');
      } catch {
        if (!cancelled) setCurrent({});
      }
    })();
    return () => { cancelled = true; };
  }, [number.agentId]);

  // Same two-step pattern as TransferRow — the parent renders the modal,
  // we hand it an `apply` closure that runs the real POST after Proceed.
  const save = () => {
    if (!requestSave) return;
    const emailTrimmed = draftEmail.trim();
    const apply = async () => {
      setBusy(true); setErr('');
      try {
        const r = await api(`/api/agents/${encodeURIComponent(number.agentId)}/notify`, {
          method: 'POST',
          body: { email: emailTrimmed },
        });
        if (r?.ok) {
          setSavedAt(new Date());
          setCurrent({ email: r.email, agentName: r.agentName });
          onSaved?.();
        } else {
          setErr('Server did not confirm the save');
        }
      } catch (e) {
        setErr(e.message || 'Could not save notification target');
        throw e;
      } finally {
        setBusy(false);
      }
    };
    requestSave({
      kind: 'notify',
      agentName: number.value || number.agentSlug || null,
      summary: `Booking copies will be emailed to ${emailTrimmed}`,
      apply,
    });
  };

  const dirty = (draftEmail || '') !== (current?.email || '');
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draftEmail.trim());

  return (
    <div className="form-card">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-slate-900">{displayName}</div>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-mute">
            <span className="font-mono text-sky-600">{number.value}</span>
            {number.agentSlug && <><span>·</span><span className="font-mono">{number.agentSlug}</span></>}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <ToolToggle
            enabled={enabled}
            busy={toggling}
            onChange={toggleEnabled}
          />
        </div>
        {savedAt && (
          <span className="text-xs text-emerald-700">✓ saved {savedAt.toLocaleTimeString()}</span>
        )}
      </div>

      <div className="mt-3">
        <label className="field-label">Notification email</label>
        <input
          type="email"
          className="input text-sm"
          value={draftEmail}
          onChange={(e) => setDraftEmail(e.target.value)}
          placeholder="your@email.com"
          autoComplete="email"
        />
      </div>

      {err && (
        <div className="mt-3 text-xs text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
          ⚠ {err}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-2 flex-wrap">
        <div className="text-[11px] text-mute">
          {current?.email
            ? <>Booking copies go to <span className="font-mono">{current.email}</span></>
            : 'No notification target set — owner won\'t receive a copy when meetings are booked.'}
        </div>
        <button
          className="btn-teal text-sm"
          disabled={busy || !emailValid || !dirty || propagationLocked}
          title={propagationLocked ? 'A previous save is still propagating — wait for the countdown to finish.' : undefined}
          onClick={save}
        >
          {busy ? 'Saving…' : propagationLocked ? '⏱️ Syncing — please wait' : '💾 Save notification'}
        </button>
      </div>
    </div>
  );
}

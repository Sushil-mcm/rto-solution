import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApp } from '../../AppContext.jsx';
import { api } from '../../api.js';
import { useVoicePreview } from '../../hooks/useVoicePreview.js';

// The KB tab used to split into 3 sub-tabs (agent / company / faq); merged
// into one continuous form per UX request — Agent identity + voice at the
// top, KB sections (Company info + FAQ) below "Behavior & routing
// instructions", with the website-import button anchoring the KB block.

// Google Gemini TTS voices (multilingual — speak any of the languages below
// natively, not phonetically). Kore is the calm, articulate default.
// `gender` mirrors the timbre of each Gemini Live voice — sourced from
// Google's published voice descriptions. Drives the F/M pill next to the
// voice name so customers can scan by perceived voice gender at a glance.
const VOICES = [
  { value: 'Kore',     label: 'Kore',     desc: 'Calm, articulate (default)', gender: 'F' },
  { value: 'Puck',     label: 'Puck',     desc: 'Bright, energetic',          gender: 'M' },
  { value: 'Charon',   label: 'Charon',   desc: 'Informative, steady',        gender: 'M' },
  { value: 'Aoede',    label: 'Aoede',    desc: 'Warm, breathy',              gender: 'F' },
  { value: 'Fenrir',   label: 'Fenrir',   desc: 'Excitable, young',           gender: 'M' },
  { value: 'Leda',     label: 'Leda',     desc: 'Youthful, friendly',         gender: 'F' },
  { value: 'Orus',     label: 'Orus',     desc: 'Firm, authoritative',        gender: 'M' },
  { value: 'Zephyr',   label: 'Zephyr',   desc: 'Bright, lively',             gender: 'F' },
  { value: 'Algieba',  label: 'Algieba',  desc: 'Smooth, balanced',           gender: 'F' },
  { value: 'Sulafat',  label: 'Sulafat',  desc: 'Refined, professional',      gender: 'M' },
];

const LANGUAGES = [
  { value: 'en-US', label: 'English (US)',     native: 'English',       flag: '🇺🇸' },
  { value: 'en-IN', label: 'English (India)',  native: 'English',       flag: '🇮🇳' },
  { value: 'hi-IN', label: 'Hindi',            native: 'हिन्दी',          flag: '🇮🇳' },
  { value: 'bn-IN', label: 'Bengali',          native: 'বাংলা',           flag: '🇮🇳' },
  { value: 'te-IN', label: 'Telugu',           native: 'తెలుగు',          flag: '🇮🇳' },
  { value: 'mr-IN', label: 'Marathi',          native: 'मराठी',           flag: '🇮🇳' },
  { value: 'ta-IN', label: 'Tamil',            native: 'தமிழ்',           flag: '🇮🇳' },
  { value: 'ur-IN', label: 'Urdu',             native: 'اُردُو',           flag: '🇮🇳' },
  { value: 'gu-IN', label: 'Gujarati',         native: 'ગુજરાતી',         flag: '🇮🇳' },
  { value: 'kn-IN', label: 'Kannada',          native: 'ಕನ್ನಡ',          flag: '🇮🇳' },
  { value: 'ml-IN', label: 'Malayalam',        native: 'മലയാളം',        flag: '🇮🇳' },
  { value: 'pa-IN', label: 'Punjabi',          native: 'ਪੰਜਾਬੀ',          flag: '🇮🇳' },
  { value: 'or-IN', label: 'Odia',             native: 'ଓଡ଼ିଆ',           flag: '🇮🇳' },
  { value: 'as-IN', label: 'Assamese',         native: 'অসমীয়া',         flag: '🇮🇳' },
];

const emptyDraft = () => ({
  // Label is the human-friendly nickname for this DID — surfaced on Numbers
  // and Billing as a pill. Edited here alongside the agent so the customer
  // sets all per-number metadata in one place.
  label: '',
  agentName: '', greeting: '', prompt: '',
  voice: 'Kore', language: 'en-US',
  kbCompany: '', kbFaqs: '',
});

export default function KbAgent() {
  const { currentUser } = useApp();
  const { playingVoice, error: previewError, play } = useVoicePreview();
  const [, setSearchParams] = useSearchParams();

  const [numbers, setNumbers] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [draft, setDraft] = useState(emptyDraft);
  // (Removed sub-tab state — Agent + Company + FAQ are now one continuous form.)
  const [savedMsg, setSavedMsg] = useState({});
  const [busy, setBusy] = useState(false);
  const [loadErr, setLoadErr] = useState('');
  // Website-import wizard state. `importing` is the modal flag; the rest is
  // the form / loading / result state held while it's open.
  const [importing, setImporting]   = useState(false);
  const [importUrl, setImportUrl]   = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [importErr, setImportErr]   = useState('');
  const [importPreview, setImportPreview] = useState(null);  // { kbCompany, kbFaqs, url, faqCount }

  // Voice chooser modal — opens when the user taps a voice row. Lets them
  // either preview the voice (uses the same /api/tts/sample endpoint as the
  // inline ▶ button) or commit it to the agent's voice setting.
  const [voiceChoice, setVoiceChoice] = useState(null);   // null | { value, label, desc, gender }

  // Language-change propagation (~120s for the dashboard to translate + reload).
  const PROPAGATION_SECONDS = 120;
  const [propagating, setPropagating] = useState(null);
  useEffect(() => {
    if (!propagating) return;
    if (propagating.secondsLeft <= 0) return;
    const t = setTimeout(() => {
      setPropagating((p) => p && { ...p, secondsLeft: p.secondsLeft - 1 });
    }, 1000);
    return () => clearTimeout(t);
  }, [propagating]);

  const loadNumbers = async () => {
    try {
      const r = await api('/api/numbers');
      setNumbers(r.numbers || []);
      setLoadErr('');
      // Leave the selector blank until the user explicitly chooses a number.
      setSelectedId((current) => (r.numbers.some((n) => n.id === current) ? current : ''));
    } catch (e) {
      setLoadErr(e.message);
    }
  };

  useEffect(() => { loadNumbers(); }, []);  // eslint-disable-line react-hooks/exhaustive-deps

  const selected = useMemo(
    () => numbers.find((n) => n.id === selectedId) || null,
    [numbers, selectedId],
  );

  // Reset draft whenever the selected number changes.
  useEffect(() => {
    if (!selected) { setDraft(emptyDraft()); return; }
    setDraft({
      label:     selected.label     || '',
      agentName: selected.agentName || '',
      greeting:  selected.greeting  || '',
      prompt:    selected.prompt    || '',
      voice:     selected.voice     || 'Kore',
      language:  selected.language  || 'en-US',
      kbCompany: selected.kbCompany || '',
      kbFaqs:    selected.kbFaqs    || '',
    });
  }, [selected]);

  if (!currentUser) return null;

  const pickNumber = (id) => {
    setSelectedId(id);
    setSearchParams((sp) => {
      if (id) sp.set('n', id);
      else sp.delete('n');
      return sp;
    }, { replace: true });
    setSavedMsg({});
  };

  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));

  // Two-step save flow:
  //   • requestSave()  — opens the confirmation modal with a brief explainer
  //   • confirmSave()  — runs after the user clicks Proceed; does the actual
  //                       PATCH and starts the propagation countdown
  //   • cancelSave()   — dismisses the modal
  // For language changes the countdown is 120 s (the dashboard's existing
  // re-translate loop). For everything else it's 120 s (KB re-sync + prompt-
  // version snapshot + agent restart).
  const PROPAGATION_GENERAL = 120;
  const [pendingSave, setPendingSave] = useState(null);

  const requestSave = (which, fields) => {
    if (!selected) return;
    setPendingSave({ which, fields });
  };

  const confirmSave = async () => {
    if (!pendingSave) return;
    const { which, fields } = pendingSave;
    const languageChanged = fields.language && fields.language !== selected.language;
    setPendingSave(null);
    setBusy(true);
    setSavedMsg((m) => ({ ...m, [which]: 'Saving…' }));
    try {
      const r = await api(`/api/numbers/${selected.id}`, { method: 'PATCH', body: fields });
      setNumbers((ns) => ns.map((n) => (n.id === selected.id ? r.number : n)));
      setSavedMsg((m) => ({ ...m, [which]: '✓ Saved · syncing' }));
      // Start the propagation countdown — 120 s for both language and other changes.
      const total = languageChanged ? PROPAGATION_SECONDS : PROPAGATION_GENERAL;
      const lang = LANGUAGES.find((l) => l.value === fields.language);
      setPropagating({
        languageLabel: languageChanged && lang
          ? `${lang.label}${lang.native && !lang.value.startsWith('en') ? ` (${lang.native})` : ''}`
          : null,
        secondsLeft: total,
        totalSeconds: total,
      });
    } catch (e) {
      setSavedMsg((m) => ({ ...m, [which]: `✗ ${e.message}` }));
    } finally {
      setBusy(false);
    }
  };

  const cancelSave = () => setPendingSave(null);

  const propagationLocked = !!propagating && propagating.secondsLeft > 0;

  if (loadErr) {
    return (
      <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/5 p-4 text-sm text-red-500">
        Couldn't load your numbers: {loadErr}
      </div>
    );
  }
  if (!numbers.length) {
    return (
      <div>
        <h1 className="text-2xl font-bold">Knowledge &amp; Agent</h1>
        <p className="text-mute mt-2">
          You don't have any phone numbers yet. Go to the <strong>Numbers</strong> tab to add one
          before configuring the agent.
        </p>
      </div>
    );
  }

  const numberLabel = (n) => {
    const parts = [n.value];
    if (n.label) parts.push(n.label);
    if (n.plan?.label) parts.push(n.plan.label);
    return parts.join(' — ');
  };

  return (
    <div>
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">Knowledge &amp; Agent</h1>
          <p className="text-mute">Each number has its own agent and knowledge base. Pick which one to edit.</p>
        </div>
        <span className="pill bg-teal-500/20 text-teal-400">● Synced</span>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-3 mb-2 flex-wrap">
          <label className="field-label !mb-0">Editing agent for</label>
          <span className="text-xs text-mute">
            {numbers.length} agent{numbers.length === 1 ? '' : 's'} on this account
          </span>
        </div>

        {/* Card grid — one tile per agent. Click to switch which agent the
            tabs below are editing. Replaces the old <select> dropdown so
            customers can scan their fleet visually instead of scrubbing
            a list. Layout mirrors a contacts/users list (avatar + name +
            secondary identity row + pills). */}
        {numbers.length === 0 && (
          <div className="form-card text-center text-mute text-sm">
            No agents yet. Add a number from the Numbers tab.
          </div>
        )}

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {numbers.map((n) => {
            const isActive = n.id === selectedId;
            const live     = n.status === 'provisioned' || n.status === 'ready';
            // Per-agent gradient avatar — hash on number digits so each
            // agent gets a stable colour the customer can recognise.
            const gradients = [
              'from-purple-500 to-fuchsia-600',
              'from-sky-500 to-indigo-600',
              'from-emerald-500 to-teal-600',
              'from-amber-500 to-orange-600',
              'from-rose-500 to-pink-600',
              'from-violet-500 to-purple-600',
              'from-cyan-500 to-blue-600',
              'from-lime-500 to-green-600',
            ];
            const digits = String(n.value || '').replace(/\D+/g, '');
            const tint = gradients[Number(digits.slice(-1) || 0) % gradients.length];
            // Display priority: the customer's own label → the customer's
            // own agent name → just the phone number (NEVER a generated
            // "Receptionist" fallback — the customer asked for blank when
            // they haven't named the agent themselves).
            const displayName = (n.label && n.label.trim())
              || (n.agentName && n.agentName.trim())
              || n.value
              || '';
            const initial = (displayName.match(/[A-Za-z0-9]/) || ['•'])[0].toUpperCase();
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => pickNumber(n.id)}
                className={`text-left rounded-xl border-2 px-3 py-3 transition flex items-center gap-3 ${
                  isActive
                    ? 'border-sky-400 bg-sky-50/40 dark:bg-sky-500/10 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900'
                }`}
              >
                {/* Avatar w/ presence dot */}
                <div className="relative shrink-0">
                  <div className={`w-11 h-11 rounded-lg bg-gradient-to-br ${tint} text-white font-bold text-lg flex items-center justify-center`}>
                    {initial}
                  </div>
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-slate-900 ${
                      live ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                    title={live ? 'Live · taking calls' : 'Not provisioned yet'}
                  />
                </div>

                {/* Identity column */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {displayName}
                    </span>
                    {n.isPrimary && (
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-sky-600 shrink-0">primary</span>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-mute">
                    <span className="font-mono">{n.value}</span>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <span className={`pill text-[9px] uppercase tracking-wider font-semibold ${
                      live
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                    }`}>
                      {live ? 'Live' : 'Setup'}
                    </span>
                    {n.plan?.label && (
                      <span className="pill text-[9px] uppercase tracking-wider font-semibold bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300">
                        {n.plan.label}
                      </span>
                    )}
                  </div>
                </div>

                {isActive && (
                  <div className="shrink-0 text-sky-600 font-bold text-lg leading-none">✓</div>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-2 text-[11px] text-mute">
          Each agent has its own knowledge base, prompt, voice, and language. Saves below apply only to the selected one.
        </div>
      </div>


      {selected && (
        <>

      {propagating && (() => {
        const fmtTime = (s) => s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
        const total = propagating.totalSeconds || PROPAGATION_SECONDS;
        return (
          <div className={`mt-4 rounded-xl border p-4 ${propagationLocked ? 'border-sky-300 bg-sky-50' : 'border-green-300 bg-green-50'}`}>
            {propagationLocked ? (
              <>
                <div className="flex items-center gap-2 text-sm font-semibold text-sky-700">
                  <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="50" strokeDashoffset="20" />
                  </svg>
                  {propagating.languageLabel
                    ? <>Updating your agent for <strong>{propagating.languageLabel}</strong> …</>
                    : <>Updating your agent …</>
                  }
                </div>
                <p className="text-xs text-slate-700 mt-1">
                  {propagating.languageLabel
                    ? 'Translating the greeting and restarting your voice agent.'
                    : 'Re-syncing knowledge base, rebuilding the prompt-version snapshot, and restarting your voice agent.'}
                  {' '}
                  <strong>Please wait {fmtTime(propagating.secondsLeft)} before placing a test call.</strong>
                </p>
                <div className="mt-3 h-1.5 w-full rounded-full bg-sky-100 overflow-hidden">
                  <div
                    className="h-full bg-sky-500 transition-all"
                    style={{ width: `${((total - propagating.secondsLeft) / total) * 100}%` }}
                  />
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="text-sm font-semibold text-green-700">
                  ✓ Ready — your agent is live
                  {propagating.languageLabel && <> in <strong>{propagating.languageLabel}</strong></>}
                  {selected?.value && (
                    <span className="font-normal text-slate-700"> · dial <span className="font-mono">{selected.value}</span> to test</span>
                  )}
                </div>
                <button onClick={() => setPropagating(null)} className="text-xs text-mute hover:text-slate-900">dismiss</button>
              </div>
            )}
          </div>
        );
      })()}

      {/* === AGENT — single form, one save button =============================
           Agent identity + voice + KB (company + FAQs) all live in one
           card. The 🌐 Import from website button sits at the top so a
           customer can bootstrap company info + FAQs in one click; the
           single 💾 Save button at the bottom pushes everything through
           the same PATCH /api/numbers/:id call. */}
      <div className="mt-4">
          <div className="flex items-center justify-end mb-3">
            <button
              type="button"
              className="px-3 py-2 rounded-lg text-xs font-semibold text-white shrink-0 bg-[linear-gradient(135deg,#0ea5e9_0%,#6366f1_55%,#8b5cf6_110%)] hover:opacity-95"
              onClick={() => { setImporting(true); setImportErr(''); setImportPreview(null); setImportUrl(''); }}
              disabled={propagationLocked}
            >
              🌐 Import knowledge from website
            </button>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            <div className="form-card">
              <div className="text-xs text-sky-600 uppercase font-semibold mb-3">Agent identity</div>

              {/* Label for the DID itself — moved here from the Numbers page
                  so all per-number settings (label, agent, voice, language,
                  KB) live in one place. The pill on Numbers/Billing reflects
                  whatever the customer saves here. */}
              <label className="field-label">🏷 Label for this number</label>
              <input
                className="input"
                value={draft.label}
                onChange={(e) => set({ label: e.target.value })}
                placeholder="e.g. Sales, Support, Gujarat Police Station…"
                disabled={propagationLocked}
              />
              <div className="text-[11px] text-mute mt-1">
                Appears as a pill on Numbers, Billing, Call history, and Recordings.
              </div>

              <label className="field-label mt-3">Agent name</label>
              <input className="input" value={draft.agentName} onChange={(e) => set({ agentName: e.target.value })} placeholder="e.g. Acme Receptionist" disabled={propagationLocked} />

              <label className="field-label mt-3">Default greeting language</label>
              <select
                className="input"
                value={draft.language}
                onChange={(e) => set({ language: e.target.value })}
                disabled={propagationLocked}
              >
                <optgroup label="English">
                  {LANGUAGES.filter((l) => l.value.startsWith('en')).map((l) => (
                    <option key={l.value} value={l.value}>{l.flag} {l.label}</option>
                  ))}
                </optgroup>
                <optgroup label="Indian languages">
                  {LANGUAGES.filter((l) => !l.value.startsWith('en')).map((l) => (
                    <option key={l.value} value={l.value}>{l.flag} {l.label} · {l.native}</option>
                  ))}
                </optgroup>
              </select>

              <label className="field-label mt-3">Greeting (first line on every call)</label>
              <textarea className="input" rows={3} value={draft.greeting} onChange={(e) => set({ greeting: e.target.value })} placeholder="Hi, thanks for calling…" disabled={propagationLocked} />
              <label className="field-label mt-3">Behavior &amp; routing instructions</label>
              <textarea className="input" rows={6} value={draft.prompt} onChange={(e) => set({ prompt: e.target.value })} placeholder="You are the AI receptionist for…" disabled={propagationLocked} />
            </div>
            <div className="form-card">
              <div className="text-xs text-teal-400 uppercase font-semibold mb-3">Voice</div>
              <div className="space-y-1">
                {VOICES.map((v) => {
                  const sel = draft.voice === v.value;
                  const playing = playingVoice === v.value;
                  // Female = pink, male = sky. Pill stays neutral on the
                  // currently-selected row so the sky outline isn't muddied.
                  const genderPillCls = v.gender === 'F'
                    ? 'bg-pink-100 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300'
                    : 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300';
                  return (
                    <div
                      key={v.value}
                      className={`voice-row${sel ? ' selected' : ''}`}
                      // Tapping the row opens the chooser modal so the
                      // customer can decide: just preview, or commit it
                      // to the agent. Clicking the inline ▶ still plays
                      // a quick preview without opening the modal.
                      onClick={() => setVoiceChoice(v)}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="voice-name font-medium text-sm flex items-center gap-2">
                          <span>{v.label}{sel ? ' ✓' : ''}</span>
                          <span className={`pill text-[10px] uppercase tracking-wider font-semibold ${genderPillCls}`}>
                            {v.gender === 'F' ? 'Female' : 'Male'}
                          </span>
                        </div>
                        <div className="text-xs text-mute">{v.desc}</div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); play(v.value, draft.language); }}
                        className="ml-2 w-7 h-7 rounded-full flex items-center justify-center text-xs hover:bg-teal-500/20 shrink-0"
                        style={{
                          color: playing ? '#06121a' : (sel ? '#5eead4' : '#94a3b8'),
                          background: playing ? 'linear-gradient(135deg, #2dd4bf, #22d3ee)' : 'transparent',
                        }}
                        title={playing ? 'Stop preview' : 'Play 5-second preview'}
                      >
                        {playing ? '◼' : '▶'}
                      </button>
                    </div>
                  );
                })}
              </div>
              {previewError && (
                <div className="mt-3 text-xs text-amber-400">⚠ {previewError}</div>
              )}
              <div className="mt-3 text-[11px] text-mute">Click ▶ to hear a 5-second preview.</div>
            </div>
          </div>

          {/* --- Company info (full width, under the two-col block) ----- */}
          <div className="form-card mt-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="text-xs text-sky-600 uppercase font-semibold tracking-wider">🏢 Company info</div>
              <span className="text-[11px] text-mute">{draft.kbCompany.length.toLocaleString()} / 50,000 chars</span>
            </div>
            <p className="text-xs text-mute mb-2">
              Free-form info this agent should always know — services, hours, pricing, policies.
            </p>
            <textarea
              className="input"
              rows={12}
              value={draft.kbCompany}
              onChange={(e) => set({ kbCompany: e.target.value })}
              placeholder="ABOUT YOUR COMPANY…"
              disabled={propagationLocked}
            />
          </div>

          {/* --- FAQ Q&A ------------------------------------------------ */}
          <div className="form-card mt-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="text-xs text-sky-600 uppercase font-semibold tracking-wider">❓ FAQ Q&amp;A</div>
              <span className="text-[11px] text-mute">{(draft.kbFaqs.match(/^Q:/gm) || []).length} Q&amp;A pairs</span>
            </div>
            <p className="text-xs text-mute mb-2">
              Format: <code>Q:</code> on one line, <code>A:</code> on the next, blank line between pairs.
            </p>
            <textarea
              className="input"
              rows={12}
              value={draft.kbFaqs}
              onChange={(e) => set({ kbFaqs: e.target.value })}
              placeholder="Q: What are your business hours?&#10;A: We're open Mon–Fri 9–6 PT.&#10;&#10;Q: …"
              disabled={propagationLocked}
            />
          </div>

          {/* --- ONE save button for the whole form --------------------- */}
          <div className="mt-6 form-card flex items-center gap-3 flex-wrap sticky bottom-2 z-10 shadow-md">
            <button
              className="btn-teal"
              disabled={busy || propagationLocked}
              onClick={() => requestSave('all', {
                label:     draft.label,
                agentName: draft.agentName,
                greeting:  draft.greeting,
                prompt:    draft.prompt,
                voice:     draft.voice,
                language:  draft.language,
                kbCompany: draft.kbCompany,
                kbFaqs:    draft.kbFaqs,
              })}
            >
              {propagationLocked ? `⏳ Locked · ${propagating.secondsLeft}s` : '💾 Save all changes'}
            </button>
            <button
              type="button"
              className="btn-ghost text-sm"
              disabled={propagationLocked}
              onClick={() => setDraft({
                label:     selected.label     || '',
                agentName: selected.agentName || '',
                greeting:  selected.greeting  || '',
                prompt:    selected.prompt    || '',
                voice:     selected.voice     || 'Kore',
                language:  selected.language  || 'en-US',
                kbCompany: selected.kbCompany || '',
                kbFaqs:    selected.kbFaqs    || '',
              })}
            >
              Discard all changes
            </button>
            <span className="text-xs text-mute">{savedMsg.all || ''}</span>
          </div>
      </div>
        </>
      )}

      {/* Save-confirmation modal — explains the 2-minute propagation window
          BEFORE the PATCH fires. Clicking Proceed runs the actual save and
          starts the countdown; Cancel just dismisses with no API call. */}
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
                  to re-sync the knowledge base, rebuild the prompt-version
                  snapshot, and restart your agent. Please don&apos;t place a
                  test call to{' '}
                  {selected?.value ? <span className="font-mono">{selected.value}</span> : 'your number'}{' '}
                  before the countdown finishes — calls placed earlier may
                  still hit the previous version.
                </p>
                <p className="mt-3 text-xs text-mute">
                  Click <strong>Proceed</strong> to save and start the 2-minute
                  window now.
                </p>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                onClick={cancelSave}
                className="btn-ghost text-sm py-2 px-4"
              >
                Cancel
              </button>
              <button
                onClick={confirmSave}
                className="btn-teal text-sm py-2 px-4"
                autoFocus
              >
                Proceed → start 2-minute window
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Voice chooser modal — opens when the customer taps a voice row.
          Two CTAs: 🎧 just preview (plays the cached 5-second sample) or
          ✅ apply to agent (commits voice into the draft, then customer
          still needs to click Save on the Agent tab to persist). */}
      {voiceChoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm px-4"
          onClick={() => setVoiceChoice(null)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs uppercase tracking-wider text-mute font-semibold">Voice</div>
                <div className="mt-0.5 text-xl font-bold flex items-center gap-2">
                  <span>{voiceChoice.label}</span>
                  <span className={`pill text-[10px] uppercase tracking-wider font-semibold ${
                    voiceChoice.gender === 'F'
                      ? 'bg-pink-100 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300'
                      : 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                  }`}>
                    {voiceChoice.gender === 'F' ? 'Female' : 'Male'}
                  </span>
                </div>
                <div className="mt-0.5 text-sm text-mute">{voiceChoice.desc}</div>
              </div>
              <button
                onClick={() => setVoiceChoice(null)}
                className="text-2xl text-mute hover:text-slate-900"
                aria-label="Close"
              >×</button>
            </div>

            {draft.voice === voiceChoice.value && (
              <div className="mt-4 text-xs text-sky-700 bg-sky-50 border border-sky-200 rounded px-3 py-2">
                ℹ This is the currently-selected voice for this number's agent.
              </div>
            )}

            <div className="mt-5 grid sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  play(voiceChoice.value, draft.language);
                  // Leave the modal open so they can hear it, compare, then
                  // decide. The ▶ icon in the row also toggles to ◼ so they
                  // can stop.
                }}
                className="px-4 py-2 rounded-lg text-sm font-semibold border border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                🎧 Just preview
              </button>
              <button
                type="button"
                onClick={() => {
                  set({ voice: voiceChoice.value });
                  setVoiceChoice(null);
                }}
                disabled={propagationLocked || draft.voice === voiceChoice.value}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-[linear-gradient(135deg,#0ea5e9_0%,#6366f1_55%,#8b5cf6_110%)] disabled:opacity-50"
              >
                {draft.voice === voiceChoice.value ? '✓ Already applied' : '✅ Apply to agent'}
              </button>
            </div>
            <p className="mt-3 text-[11px] text-mute text-right">
              {draft.voice === voiceChoice.value
                ? 'Already the active voice for this number — close to dismiss.'
                : 'Applying loads it into the draft. Click 💾 Save agent settings on the Agent tab to push it live.'}
            </p>
          </div>
        </div>
      )}

      {/* Website-import modal — paste a URL, Grok extracts company info +
          FAQs from the visible page text, customer reviews the preview and
          chooses Replace or Append into the draft. Still requires the
          existing Save button on each tab to persist. */}
      {importing && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 backdrop-blur-sm px-4 py-10 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-lg font-bold">🌐 Build knowledge base from your website</div>
                <p className="text-xs text-mute mt-1">
                  Paste your homepage URL. We'll read it, extract the most
                  receptionist-relevant facts, and generate Company info +
                  FAQs you can review before saving.
                </p>
              </div>
              <button
                onClick={() => !importBusy && setImporting(false)}
                className="text-2xl text-mute hover:text-slate-900"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <label className="field-label mt-4">Website URL</label>
            <input
              className="input text-sm font-mono"
              placeholder="https://yourcompany.com"
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
              disabled={importBusy}
              onKeyDown={(e) => { if (e.key === 'Enter' && !importBusy) runImport(); }}
            />
            <div className="field-help">
              Single-page fetch — works best on a homepage or "About" page that
              already names your services / hours / location.
            </div>

            {importErr && (
              <div className="mt-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
                ⚠ {importErr}
              </div>
            )}

            {importPreview && (
              <div className="mt-4 space-y-3">
                <div className="text-xs text-mute uppercase tracking-wider font-semibold">Preview</div>
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-mute font-semibold mb-1">Company info ({importPreview.kbCompany.length.toLocaleString()} chars)</div>
                  <pre className="text-xs whitespace-pre-wrap bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded p-3 max-h-48 overflow-y-auto">
                    {importPreview.kbCompany || '(empty)'}
                  </pre>
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-mute font-semibold mb-1">FAQs ({importPreview.faqCount} Q&amp;A pairs)</div>
                  <pre className="text-xs whitespace-pre-wrap bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded p-3 max-h-48 overflow-y-auto">
                    {importPreview.kbFaqs || '(no FAQs extracted)'}
                  </pre>
                </div>
                <div className="text-[11px] text-mute">
                  Source: <span className="font-mono text-sky-600 break-all">{importPreview.url}</span>
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              {!importPreview ? (
                <>
                  <button
                    type="button"
                    className="btn-ghost text-sm"
                    onClick={() => setImporting(false)}
                    disabled={importBusy}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={runImport}
                    disabled={importBusy || !importUrl.trim()}
                    className="px-4 py-2 rounded-lg text-white text-sm font-semibold bg-[linear-gradient(135deg,#0ea5e9_0%,#6366f1_55%,#8b5cf6_110%)] disabled:opacity-50"
                  >
                    {importBusy ? '⏳ Reading site…' : '✨ Extract Knowledge Base'}
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="btn-ghost text-sm" onClick={() => setImporting(false)}>
                    Close (don't import)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      // Append — keep what the user already wrote, add new content below.
                      set({
                        kbCompany: [draft.kbCompany, importPreview.kbCompany].filter(Boolean).join('\n\n'),
                        kbFaqs:    [draft.kbFaqs,    importPreview.kbFaqs   ].filter(Boolean).join('\n\n'),
                      });
                      setImporting(false);
                    }}
                    className="btn-ghost text-sm"
                  >
                    ➕ Append to existing
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      // Replace — overwrite both fields with the extracted content.
                      set({ kbCompany: importPreview.kbCompany, kbFaqs: importPreview.kbFaqs });
                      setImporting(false);
                    }}
                    className="px-4 py-2 rounded-lg text-white text-sm font-semibold bg-[linear-gradient(135deg,#0ea5e9_0%,#6366f1_55%,#8b5cf6_110%)]"
                  >
                    ✅ Replace draft &amp; close
                  </button>
                </>
              )}
            </div>
            <p className="mt-2 text-[11px] text-mute text-right">
              {!importPreview
                ? "We'll show you the extracted content before anything is saved."
                : "Click ➕ Append or ✅ Replace to load into the editor — you still need to click Save on each tab to persist."}
            </p>
          </div>
        </div>
      )}
    </div>
  );

  // Helper hoisted into the component scope so it can read importUrl/setters
  // and the draft setter without prop drilling. Plain function declaration is
  // hoisted, so the JSX above can reference it.
  function runImport() {
    if (!importUrl.trim()) return;
    setImportBusy(true);
    setImportErr('');
    setImportPreview(null);
    api('/api/kb/import-from-website', {
      method: 'POST',
      body: { url: importUrl.trim() },
    })
      .then((r) => setImportPreview({
        kbCompany: r.kbCompany || '',
        kbFaqs:    r.kbFaqs    || '',
        url:       r.url       || importUrl.trim(),
        faqCount:  r.faqCount  || 0,
      }))
      .catch((e) => setImportErr(e.message || 'Could not import from that URL'))
      .finally(() => setImportBusy(false));
  }
}

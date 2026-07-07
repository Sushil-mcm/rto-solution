// =============================================================================
// Tickets + location-based officer routing.
//
// Two capabilities, both driven by the LiveKit voice agent calling back into
// this portal over HTTP (the same shape as the meeting webhook). NOTHING here
// touches the MCP client — the agent-side tools that call these endpoints are
// added on the LiveKit side (see docs/LIVEKIT-TICKETS-CONTRACT.md).
//
//   1. Tickets     — the agent raises a ticket during a call; on a later call
//                    it looks the caller up by phone number and continues the
//                    conversation based on the ticket's current status.
//   2. Officer     — if the caller wants a real RTO person for their location,
//      routing        the agent looks up the officer that covers that location
//                     and transfers the call to their phone number.
//
// Auth for the agent-facing endpoints is a shared secret sent as
//   X-Agent-Secret: <AGENT_WEBHOOK_SECRET>
// (falls back to MEETING_WEBHOOK_SECRET; open in dev when neither is set).
// The dashboard-facing endpoints use the portal's normal bearer `auth`.
// =============================================================================
import crypto from 'crypto';

const AGENT_SECRET = process.env.AGENT_WEBHOOK_SECRET || process.env.MEETING_WEBHOOK_SECRET || '';

const TICKET_STATUSES  = ['open', 'in_progress', 'resolved', 'closed'];
const digitsOf = (s) => String(s || '').replace(/\D+/g, '');

const STATUS_SAY = {
  open:        'open and awaiting review',
  in_progress: 'in progress',
  resolved:    'resolved',
  closed:      'closed',
};

// ---- migrations -------------------------------------------------------------
export async function ticketsMigrations(q) {
  await q(`
    CREATE TABLE IF NOT EXISTS tickets (
      id             SERIAL PRIMARY KEY,
      ticket_no      TEXT UNIQUE,
      user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      caller_phone   TEXT,
      caller_name    TEXT,
      category       TEXT,
      subject        TEXT,
      description    TEXT,
      vehicle_number TEXT,
      location       TEXT,
      status         TEXT NOT NULL DEFAULT 'open',
      priority       TEXT NOT NULL DEFAULT 'normal',
      call_id        TEXT,
      last_call_id   TEXT,
      agent_notes    TEXT,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_tickets_user   ON tickets(user_id)`);
  await q(`CREATE INDEX IF NOT EXISTS idx_tickets_caller ON tickets(user_id, caller_phone)`);
  await q(`CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status)`);

  await q(`
    CREATE TABLE IF NOT EXISTS ticket_events (
      id         SERIAL PRIMARY KEY,
      ticket_id  INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      actor      TEXT,
      type       TEXT,
      note       TEXT,
      call_id    TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_ticket_events_ticket ON ticket_events(ticket_id)`);

  await q(`
    CREATE TABLE IF NOT EXISTS rto_officers (
      id         SERIAL PRIMARY KEY,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name       TEXT,
      phone      TEXT,
      email      TEXT,
      country    TEXT,
      region     TEXT,
      city       TEXT,
      rta_code   TEXT,
      languages  TEXT,
      active     BOOLEAN NOT NULL DEFAULT true,
      priority   INTEGER NOT NULL DEFAULT 100,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_rto_officers_user ON rto_officers(user_id)`);
}

// ---- helpers ----------------------------------------------------------------
function agentAuthed(req) {
  if (!AGENT_SECRET) return true; // dev open mode — set AGENT_WEBHOOK_SECRET in prod
  const got = String(
    req.headers['x-agent-secret'] ||
    (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || '',
  );
  const a = Buffer.from(got, 'utf8');
  const b = Buffer.from(AGENT_SECRET, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Resolve which portal tenant (user_id) owns the DID the citizen dialled.
// The agent knows its own inbound number; we match it against user_numbers
// first (per-number model) then the legacy users.number_value.
async function tenantIdFromNumber(q, number) {
  const d = digitsOf(number);
  if (!d) return null;
  let r = await q(
    `SELECT user_id FROM user_numbers
      WHERE regexp_replace(number_value, '\\D', '', 'g') = $1 LIMIT 1`, [d]);
  if (r.rowCount) return r.rows[0].user_id;
  r = await q(
    `SELECT id FROM users
      WHERE regexp_replace(number_value, '\\D', '', 'g') = $1 LIMIT 1`, [d]);
  return r.rowCount ? r.rows[0].id : null;
}

// Accept several aliases for the DID / caller the agent might send.
const pickAgentNumber = (b) => b.agent_number || b.to || b.called_number || b.did || b.phone_number_called;
const pickCaller      = (b) => b.caller_phone || b.from || b.caller || b.ani;

const shapeTicket = (t) => ({
  id: t.id, ticketNo: t.ticket_no, status: t.status, priority: t.priority,
  callerName: t.caller_name, callerPhone: t.caller_phone,
  category: t.category, subject: t.subject, description: t.description,
  vehicleNumber: t.vehicle_number, location: t.location,
  agentNotes: t.agent_notes, callId: t.call_id, lastCallId: t.last_call_id,
  createdAt: t.created_at, updatedAt: t.updated_at,
});

const shapeOfficer = (o) => ({
  id: o.id, name: o.name, phone: o.phone, email: o.email,
  country: o.country, region: o.region, city: o.city, rtaCode: o.rta_code,
  languages: o.languages, active: o.active, priority: o.priority,
  createdAt: o.created_at, updatedAt: o.updated_at,
});

// =============================================================================
export function mountTickets(app, { q, auth }) {
  const logEvent = (ticketId, actor, type, note, callId) =>
    q(`INSERT INTO ticket_events (ticket_id, actor, type, note, call_id)
       VALUES ($1,$2,$3,$4,$5)`, [ticketId, actor, type, note || null, callId || null])
      .catch((e) => console.warn('[tickets] event log failed:', e.message));

  // ==========================================================================
  // AGENT-FACING (called by the LiveKit agent during a live call).
  // ==========================================================================

  // Raise a ticket from a caller report.
  app.post('/api/agent/tickets', async (req, res) => {
    if (!agentAuthed(req)) return res.status(401).json({ error: 'invalid agent secret' });
    const b = req.body || {};
    const userId = b.user_id || await tenantIdFromNumber(q, pickAgentNumber(b));
    if (!userId) return res.status(404).json({ error: 'could not resolve tenant from agent_number' });

    const ins = await q(
      `INSERT INTO tickets
         (user_id, caller_phone, caller_name, category, subject, description,
          vehicle_number, location, call_id, last_call_id, agent_notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10) RETURNING *`,
      [userId, pickCaller(b), b.caller_name || null, b.category || null,
       b.subject || null, b.description || null, b.vehicle_number || null,
       b.location || null, b.call_id || null, b.notes || null],
    );
    let t = ins.rows[0];
    const ticketNo = `TKT-${new Date(t.created_at).getFullYear()}-${String(t.id).padStart(4, '0')}`;
    const upd = await q(`UPDATE tickets SET ticket_no = $1 WHERE id = $2 RETURNING *`, [ticketNo, t.id]);
    t = upd.rows[0];
    logEvent(t.id, 'agent', 'created', b.description || b.subject || null, b.call_id);

    res.json({
      ok: true, ticket: shapeTicket(t),
      ticket_no: t.ticket_no,
      say: `I've registered your complaint. Your ticket number is ${t.ticket_no}. Please keep it for follow-up.`,
    });
  });

  // Look a caller up on a later call and continue based on ticket status.
  app.get('/api/agent/tickets/lookup', async (req, res) => {
    if (!agentAuthed(req)) return res.status(401).json({ error: 'invalid agent secret' });
    const userId = req.query.user_id || await tenantIdFromNumber(q, pickAgentNumber(req.query));
    if (!userId) return res.status(404).json({ error: 'could not resolve tenant from agent_number' });
    const caller = digitsOf(pickCaller(req.query));
    if (!caller) return res.json({ found: false, count: 0, tickets: [], say: '' });

    const openOnly = String(req.query.open_only || 'false') === 'true';
    const r = await q(
      `SELECT * FROM tickets
        WHERE user_id = $1
          AND regexp_replace(COALESCE(caller_phone,''), '\\D', '', 'g') = $2
          ${openOnly ? `AND status IN ('open','in_progress')` : ''}
        ORDER BY updated_at DESC LIMIT 10`, [userId, caller]);

    const tickets = r.rows.map(shapeTicket);
    const latest = tickets[0] || null;
    const openish = tickets.filter((t) => t.status === 'open' || t.status === 'in_progress');
    let say = '';
    if (latest) {
      const subj = latest.subject || latest.category || 'your request';
      say = `Welcome back. You have ${openish.length ? 'an active' : 'a'} ticket ${latest.ticketNo} about ${subj}, and it is currently ${STATUS_SAY[latest.status] || latest.status}.`;
    }
    res.json({ found: !!latest, count: tickets.length, open_count: openish.length, latest, tickets, say });
  });

  // Update a ticket's status / notes (agent or a status callback).
  app.post('/api/agent/tickets/update', async (req, res) => {
    if (!agentAuthed(req)) return res.status(401).json({ error: 'invalid agent secret' });
    const b = req.body || {};
    if (!b.ticket_no) return res.status(400).json({ error: 'ticket_no required' });
    if (b.status && !TICKET_STATUSES.includes(b.status)) {
      return res.status(400).json({ error: `status must be one of ${TICKET_STATUSES.join(', ')}` });
    }
    const r = await q(
      `UPDATE tickets SET
         status       = COALESCE($2, status),
         agent_notes  = COALESCE($3, agent_notes),
         last_call_id = COALESCE($4, last_call_id),
         updated_at   = NOW()
       WHERE ticket_no = $1 RETURNING *`,
      [b.ticket_no, b.status || null, b.note || null, b.call_id || null]);
    if (!r.rowCount) return res.status(404).json({ error: 'ticket not found' });
    logEvent(r.rows[0].id, 'agent', b.status ? 'status_changed' : 'note', b.note || b.status, b.call_id);
    res.json({ ok: true, ticket: shapeTicket(r.rows[0]) });
  });

  // Find the real RTO officer that covers the caller's location, to transfer to.
  app.get('/api/agent/officer/lookup', async (req, res) => {
    if (!agentAuthed(req)) return res.status(401).json({ error: 'invalid agent secret' });
    const userId = req.query.user_id || await tenantIdFromNumber(q, pickAgentNumber(req.query));
    if (!userId) return res.status(404).json({ error: 'could not resolve tenant from agent_number' });

    const city    = (req.query.city    || '').trim();
    const region  = (req.query.region  || req.query.state || '').trim();
    const country  = (req.query.country || '').trim();
    const loc     = (req.query.location || '').trim().toLowerCase();

    const r = await q(
      `SELECT * FROM rto_officers WHERE user_id = $1 AND active = true`, [userId]);
    if (!r.rowCount) return res.json({ found: false, say: 'No officer is configured yet.' });

    const norm = (s) => String(s || '').trim().toLowerCase();
    const score = (o) => {
      let s = 0;
      if (city   && norm(o.city)   === norm(city))   s += 100;
      if (region && norm(o.region) === norm(region)) s += 40;
      if (country&& norm(o.country)=== norm(country))s += 10;
      if (loc) { // free-text location match against any field
        if ([o.city, o.region, o.country, o.rta_code].some((f) => loc.includes(norm(f)) && norm(f))) s += 60;
      }
      return s;
    };
    const ranked = r.rows
      .map((o) => ({ o, s: score(o) }))
      .sort((a, b) => (b.s - a.s) || (a.o.priority - b.o.priority));
    // If nothing matched on location, fall back to the highest-priority officer.
    const best = ranked[0].s > 0 ? ranked[0].o : ranked.sort((a, b) => a.o.priority - b.o.priority)[0].o;

    res.json({
      found: true,
      matched: ranked[0].s > 0,
      officer: shapeOfficer(best),
      dial: best.phone,
      say: `Connecting you to ${best.name || 'our RTO officer'}${best.city ? ' in ' + best.city : ''}. Please hold.`,
    });
  });

  // ==========================================================================
  // DASHBOARD-FACING (the RTO business, bearer-authed, scoped to its own rows).
  // ==========================================================================
  const owns = (req) => req.user.id;

  app.get('/api/tickets', auth, async (req, res) => {
    const { status } = req.query;
    const r = await q(
      `SELECT * FROM tickets WHERE user_id = $1
        ${status && TICKET_STATUSES.includes(status) ? `AND status = '${status}'` : ''}
        ORDER BY created_at DESC LIMIT 500`, [owns(req)]);
    res.json({ tickets: r.rows.map(shapeTicket) });
  });

  app.get('/api/tickets/:id', auth, async (req, res) => {
    const r = await q(`SELECT * FROM tickets WHERE id = $1 AND user_id = $2`, [req.params.id, owns(req)]);
    if (!r.rowCount) return res.status(404).json({ error: 'not found' });
    const ev = await q(`SELECT * FROM ticket_events WHERE ticket_id = $1 ORDER BY created_at ASC`, [req.params.id]);
    res.json({ ticket: shapeTicket(r.rows[0]), events: ev.rows });
  });

  app.patch('/api/tickets/:id', auth, async (req, res) => {
    const b = req.body || {};
    if (b.status && !TICKET_STATUSES.includes(b.status)) {
      return res.status(400).json({ error: `status must be one of ${TICKET_STATUSES.join(', ')}` });
    }
    const r = await q(
      `UPDATE tickets SET
         status       = COALESCE($3, status),
         priority     = COALESCE($4, priority),
         category     = COALESCE($5, category),
         agent_notes  = COALESCE($6, agent_notes),
         updated_at   = NOW()
       WHERE id = $1 AND user_id = $2 RETURNING *`,
      [req.params.id, owns(req), b.status || null, b.priority || null, b.category || null, b.notes ?? null]);
    if (!r.rowCount) return res.status(404).json({ error: 'not found' });
    logEvent(r.rows[0].id, req.user.email || 'dashboard', b.status ? 'status_changed' : 'note', b.notes || b.status);
    res.json({ ticket: shapeTicket(r.rows[0]) });
  });

  // ---- officer CRUD ----
  app.get('/api/officers', auth, async (req, res) => {
    const r = await q(`SELECT * FROM rto_officers WHERE user_id = $1 ORDER BY priority ASC, id ASC`, [owns(req)]);
    res.json({ officers: r.rows.map(shapeOfficer) });
  });

  app.post('/api/officers', auth, async (req, res) => {
    const b = req.body || {};
    if (!b.name && !b.phone) return res.status(400).json({ error: 'name or phone required' });
    const r = await q(
      `INSERT INTO rto_officers (user_id, name, phone, email, country, region, city, rta_code, languages, active, priority)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [owns(req), b.name || null, b.phone || null, b.email || null, b.country || 'IN',
       b.region || null, b.city || null, b.rtaCode || null, b.languages || null,
       b.active !== false, Number.isFinite(+b.priority) ? +b.priority : 100]);
    res.json({ officer: shapeOfficer(r.rows[0]) });
  });

  app.patch('/api/officers/:id', auth, async (req, res) => {
    const b = req.body || {};
    const r = await q(
      `UPDATE rto_officers SET
         name=COALESCE($3,name), phone=COALESCE($4,phone), email=COALESCE($5,email),
         country=COALESCE($6,country), region=COALESCE($7,region), city=COALESCE($8,city),
         rta_code=COALESCE($9,rta_code), languages=COALESCE($10,languages),
         active=COALESCE($11,active), priority=COALESCE($12,priority), updated_at=NOW()
       WHERE id=$1 AND user_id=$2 RETURNING *`,
      [req.params.id, owns(req), b.name ?? null, b.phone ?? null, b.email ?? null,
       b.country ?? null, b.region ?? null, b.city ?? null, b.rtaCode ?? null,
       b.languages ?? null, typeof b.active === 'boolean' ? b.active : null,
       Number.isFinite(+b.priority) ? +b.priority : null]);
    if (!r.rowCount) return res.status(404).json({ error: 'not found' });
    res.json({ officer: shapeOfficer(r.rows[0]) });
  });

  app.delete('/api/officers/:id', auth, async (req, res) => {
    const r = await q(`DELETE FROM rto_officers WHERE id=$1 AND user_id=$2 RETURNING id`, [req.params.id, owns(req)]);
    if (!r.rowCount) return res.status(404).json({ error: 'not found' });
    res.json({ ok: true });
  });

  console.log('[tickets] routes mounted' + (AGENT_SECRET ? ' (agent secret set)' : ' (agent endpoints OPEN — no secret)'));
}

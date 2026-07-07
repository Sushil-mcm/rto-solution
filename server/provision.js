// One-shot inbound provisioning for a customer — pure MCP.
//
//   Signup → Pay → Buy number → create_inbound_trunk → create_agent
//     → start_agent → create_dispatch_rule → status='ready'
//
// All telephony writes go through MCP (the new write tools added in 2026):
//   create_inbound_trunk, create_agent, start_agent, create_dispatch_rule,
//   add_phone_number_to_trunk, list_sip_trunks, list_dispatch_rules,
//   get_agent_by_slug. No more dashboard form-POST / session cookies.
//
// Idempotent: re-running for the same user finds the existing trunk by phone
// number, the existing agent by slug, and the existing dispatch rule by trunk
// binding; only the missing pieces are created.

import { q } from './db.js';
import { callTool, mcpConfigured } from './mcp.js';
import {
  setAgentLanguage, assignAgentToNumber, applyDefaultBehavior, getActiveAgentForNumber,
} from './language.js';

// Allowed source IPs for the inbound trunk. The number provider sends SIP
// INVITEs from SIP_GATEWAY_IP; anything else is rejected at the LiveKit edge.
const SIP_GATEWAY_IP = process.env.SIP_GATEWAY_IP || '45.126.188.28';

// LiveKit worker name. Every dispatch rule we create binds this worker; the
// actual per-customer agent is selected via the agent_slug in metadata.
const LIVEKIT_AGENT_WORKER = 'dashboard-voice-agent';

const slugify = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'customer';

const namesFor = (user) => {
  const base = slugify(user.company || user.username || user.email.split('@')[0]);
  const slug = `${base}-agent`.slice(0, 40);
  return {
    base,
    trunkName: `${user.company || base} Inbound Trunk`,
    ruleName: `${user.company || base} Inbound Rule`,
    roomName: `${base}-room`,
    agentSlug: slug,
    agentName: `${user.company || base} Receptionist`,
  };
};

const setStatus = async (userId, status, error = null, fields = {}) => {
  const cols = ['provisioning_status = $1', 'provisioning_error = $2'];
  const vals = [status, error];
  let i = 3;
  for (const [k, v] of Object.entries(fields)) {
    cols.push(`${k} = $${i++}`);
    vals.push(v);
  }
  if (status === 'ready') cols.push(`provisioned_at = NOW()`);
  vals.push(userId);
  await q(`UPDATE users SET ${cols.join(', ')}, updated_at = NOW() WHERE id = $${i}`, vals);
};

// MCP tool calls return { content: [{text: "<json>"}], structuredContent: {...} }.
// Unwrap to the actual payload — preferring the structured form when present.
const unwrap = (r) => {
  if (!r) return null;
  if (r.structuredContent?.result !== undefined) {
    try { return JSON.parse(r.structuredContent.result); }
    catch { return r.structuredContent.result; }
  }
  if (Array.isArray(r.content)) {
    const txt = r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
    try { return JSON.parse(txt); } catch { return { text: txt }; }
  }
  return r;
};

const callMcp = async (name, args = {}) => {
  if (!mcpConfigured) throw new Error('MCP not configured — set MCP_URL and MCP_TOKEN');
  const raw = await callTool(name, args);
  const out = unwrap(raw);
  if (out && (out.error || out.success === false)) {
    throw new Error(`MCP ${name} failed: ${JSON.stringify(out).slice(0, 200)}`);
  }
  return out;
};

const e164 = (raw) => {
  const d = String(raw || '').replace(/\D+/g, '');
  return d.startsWith('+') ? d : `+${d}`;
};
const digits = (raw) => String(raw || '').replace(/\D+/g, '');

// -- Step 1: Inbound SIP trunk ------------------------------------------------
const ensureTrunk = async (user, names) => {
  const target = digits(user.number_value);

  // Reuse existing trunk if any inbound trunk already lists this number.
  const trunks = unwrap(await callMcp('list_sip_trunks', {}));
  const inbound = Array.isArray(trunks?.inbound) ? trunks.inbound : [];
  const found = inbound.find((t) =>
    (t.numbers || []).some((n) => digits(n) === target),
  );
  if (found) {
    return { id: found.sip_trunk_id || found.id, name: found.name, created: false };
  }

  const created = await callMcp('create_inbound_trunk', {
    name: names.trunkName,
    numbers: [e164(user.number_value)],
    allowed_addresses: [SIP_GATEWAY_IP],
    metadata: JSON.stringify({ number_format: 'with_plus', user_id: String(user.id) }),
  });

  // Different MCP servers return the trunk in slightly different shapes:
  //   dashboard.9278.io → { sip_trunk_id }
  //   dashboard.9278.ai → { trunk_id }
  //   wrapped variants  → { trunk: { sip_trunk_id } }
  const id = created?.sip_trunk_id
          || created?.trunk_id
          || created?.id
          || created?.trunk?.sip_trunk_id
          || created?.trunk?.trunk_id;
  if (!id) throw new Error('create_inbound_trunk returned no ID: ' + JSON.stringify(created).slice(0, 200));
  return { id, name: created?.name || names.trunkName, created: true };
};

// -- Step 2: Voice agent ------------------------------------------------------
const ensureAgent = async (user, names) => {
  try {
    const existing = unwrap(await callMcp('get_agent_by_slug', { slug: names.agentSlug }));
    if (existing?.id) return { id: existing.id, slug: names.agentSlug, created: false };
  } catch {
    // Treat "not found" as fall-through to create.
  }

  const greeting = user.greeting?.trim()
    || `Hi, thanks for calling ${user.company || 'us'}. How can I help today?`;

  const prompt = user.prompt?.trim()
    || `You are the AI receptionist for ${user.company || 'this business'}. Be warm, helpful, and concise. Answer from the knowledge base when possible. Take a name + reason when you can't help.`;

  // Create the agent with just identity + persona. The provider stack
  // (realtime mode, Gemini 3.1 Flash Live, auto-detect language, Leda voice)
  // is applied automatically by the dashboard's livekit-agent-behavior-watcher
  // within 60s of agent creation. Setting it from here just churns.
  const created = await callMcp('create_agent', {
    name: names.agentName,
    slug: names.agentSlug,
    instructions: prompt,
    initial_greeting: greeting,
    llm_provider: 'xai',
    llm_model:    'grok-4-fast-non-reasoning',
  });
  const agentBlob = created?.agent || created;
  const id = agentBlob?.id || agentBlob?.agent_id;
  if (!id) throw new Error('create_agent returned no ID: ' + JSON.stringify(created).slice(0, 200));

  // Defensive re-set of greeting on the agent (create_agent sometimes stores
  // the wrong field shape). Language switching is handled separately via the
  // per-number set_number_language MCP tool — the original agent is the
  // English baseline; clones are created on demand for non-English numbers.
  try {
    await callMcp('update_agent_config', {
      agent_id: id,
      initial_greeting: greeting,
    });
  } catch (e) {
    console.warn('[provision] update_agent_config patch failed:', e.message);
  }

  return { id, slug: names.agentSlug, created: true };
};

// -- Step 3: Start agent ------------------------------------------------------
const startAgent = async (agent) => {
  try {
    await callMcp('start_agent', { agent_id: agent.id });
  } catch (e) {
    // Already running counts as success.
    if (!/already|running/i.test(e.message)) throw e;
  }
};

// Provision an EXTRA number for an existing user. Each number gets its OWN
// agent (separate KB / greeting / prompt / voice / language). The new agent's
// initial config is seeded from the row in user_numbers (which the caller
// pre-populated from either the primary number's defaults or fresh values).
//
// Steps:
//   1. Inbound trunk for this DID (idempotent — reuses if one already lists it)
//   2. Create a new agent with this number's persona + KB
//   3. Start the agent
//   4. assign_agent_to_number → wires dispatch → this agent
//   5. set_agent_language (locks the realtime model)
//   6. apply_default_behavior (syncs prompt-version snapshot)
//   7. Persist agent id/slug back to user_numbers
export async function provisionAdditionalNumber(userId, phoneNumber) {
  // Load user (for slug derivation) AND this number's row (for agent config).
  const ur = await q(
    `SELECT id, company, username, email FROM users WHERE id = $1`,
    [userId],
  );
  if (!ur.rowCount) throw new Error('User not found');
  const user = ur.rows[0];

  const nr = await q(
    `SELECT id, number_value, label, agent_name, greeting, prompt,
            kb_company, kb_faqs, voice, language
       FROM user_numbers WHERE user_id = $1 AND number_value = $2`,
    [userId, phoneNumber],
  );
  if (!nr.rowCount) throw new Error(`No user_numbers row for ${phoneNumber}`);
  const numRow = nr.rows[0];

  // Compute a per-number slug that's distinct from the primary's. Each number
  // gets its own slug so they map 1:1 to agents on 9278's dashboard.
  const base = slugify(user.company || user.username || (user.email || '').split('@')[0]) || 'customer';
  const last4 = digits(phoneNumber).slice(-4) || String(numRow.id);
  const agentSlug = `${base}-${last4}-agent`.slice(0, 40);
  // Agent name: keep blank when the customer hasn't supplied one. If MCP
  // rejects an empty string we'll fall back to the slug as a last-resort
  // placeholder, but we DON'T generate a "Receptionist (1234)" style name
  // because the customer asked for the field to read blank until they
  // explicitly set it on the KB Agent page.
  const agentDisplayName = (numRow.agent_name && numRow.agent_name.trim()) || '';
  const greeting = numRow.greeting?.trim()
    || `Hi, thanks for calling ${user.company || 'us'}. How can I help today?`;
  const prompt = numRow.prompt?.trim()
    || `You are the AI receptionist for ${user.company || 'this business'}. Be warm, helpful, and concise. Answer from the knowledge base when possible. Take a name + reason when you can't help.`;
  const kbParts = [];
  if (numRow.kb_company?.trim()) kbParts.push('## Company info\n' + numRow.kb_company.trim());
  if (numRow.kb_faqs?.trim())    kbParts.push('## FAQs\n' + numRow.kb_faqs.trim());
  const knowledgeBase = kbParts.join('\n\n');
  const language = numRow.language || 'en-US';

  // 1) Trunk for this DID.
  const trunkUser = { ...user, number_value: phoneNumber };
  const trunkNames = {
    trunkName: `${user.company || user.username || 'Customer'} Inbound Trunk (${last4})`,
  };
  const trunk = await ensureTrunk(trunkUser, trunkNames);

  // 2) Agent — create if a previous run didn't, otherwise reuse by slug.
  let agentId = null;
  try {
    const existing = unwrap(await callMcp('get_agent_by_slug', { slug: agentSlug }));
    if (existing?.id) agentId = existing.id;
  } catch { /* fall through to create */ }

  if (!agentId) {
    const created = await callMcp('create_agent', {
      // MCP requires a non-empty name for create. We pass the slug as a
      // structural placeholder when blank — the customer-facing name
      // field (which our UI reads from MCP) is updated to empty after
      // creation in the post-create update below.
      name: agentDisplayName || agentSlug,
      slug: agentSlug,
      instructions: prompt,
      initial_greeting: greeting,
      llm_provider: 'xai',
      llm_model:    'grok-4-fast-non-reasoning',
    });
    const blob = created?.agent || created;
    agentId = blob?.id || blob?.agent_id;
    if (!agentId) throw new Error('create_agent returned no ID');

    // Push KB on the same write — create_agent doesn't take knowledge_base.
    if (knowledgeBase) {
      try { await callMcp('update_agent_config', { agent_id: agentId, knowledge_base: knowledgeBase }); }
      catch (e) { console.warn('[provisionAdditional] KB write failed:', e.message); }
    }
    // Clear the name back to empty when the customer didn't supply one
    // (create_agent required something non-empty, so we passed the slug).
    if (!agentDisplayName) {
      try { await callMcp('update_agent_config', { agent_id: agentId, name: '' }); }
      catch (e) { console.warn('[provisionAdditional] name-clear failed:', e.message); }
    }
  }

  // 3) Start agent (already-running is fine).
  try { await callMcp('start_agent', { agent_id: agentId }); }
  catch (e) { if (!/already|running/i.test(e.message)) console.warn('[provisionAdditional] start_agent:', e.message); }

  // 4) Ensure a dispatch rule exists for this trunk BEFORE assigning the
  //    agent. dashboard.9278.io's `assign_agent_to_number` only *updates*
  //    an existing rule's room_config.agents[*].metadata.agent_slug —
  //    it does NOT create the rule. Without this step the assign call
  //    fails with "No (or multiple) dispatch rules for trunk <id>".
  //    ensureDispatchRule sends the `agents` field inline so the rule
  //    is created with the right agent_slug populated from the start.
  const dispatchRule = await ensureDispatchRule(
    trunk,
    { id: agentId, slug: agentSlug },
    {
      ruleName: `${user.company || user.username || 'Customer'} Inbound Rule (${last4})`,
      roomName: `${agentSlug}-room`,
    },
  );

  // 5) Dispatch wiring.
  const out = await assignAgentToNumber({
    phoneNumber,
    agent: agentSlug,
    autoRecord: true,
  });

  // 5) Language lock.
  try { await setAgentLanguage({ agent: agentId, agentId, language }); }
  catch (e) { console.warn('[provisionAdditional] setAgentLanguage failed:', e.message); }

  // 6) Apply watcher template / sync prompt-version snapshot.
  try { await applyDefaultBehavior(agentId); }
  catch (e) { console.warn('[provisionAdditional] applyDefaultBehavior failed:', e.message); }

  // 7) Persist agent id/slug back so the editor can target this exact agent.
  await q(
    `UPDATE user_numbers
        SET agent_id = $1, agent_slug = $2, updated_at = NOW()
      WHERE id = $3`,
    [agentId, agentSlug, numRow.id],
  );

  return {
    ok: true,
    phoneNumber,
    trunkId: trunk.id,
    // dashboard.9278.io → dispatch_rule_id, .ai variant → rule_id; tolerate both.
    dispatchRuleId: out.dispatch_rule_id || out.rule_id || null,
    agentSlug,
    agentId,
  };
}

// -- Step 4a: Ensure a dispatch rule exists for this trunk --------------------
// create_dispatch_rule on dashboard.9278.io now accepts an `agents` array
// (shipped cefb7dc). Passing it inline at create time populates
// room_config.agents → assign_agent_to_number can find the entry to update
// → fully automated signup, no manual dashboard step.
//
// Idempotent: lists rules, returns the existing rule if one matches the
// trunk. Creates a new rule with rule_type=individual + agents inline
// when none is found.
//
// Healing: when the matched rule's room_config.agents is empty (left over
// from before the `agents` MCP shipped), we surface a warning. update
// can't fix it in place yet — see the README note at the top of this
// file for the manual cleanup recipe.
const ruleHasAgents = (r) => {
  // The MCP returns the proto blob base64-encoded in `rule_json` — we just
  // need a yes/no on whether room_config.agents has any entries.
  if (!r?.rule_json) return false;
  try {
    const decoded = JSON.parse(Buffer.from(r.rule_json, 'base64').toString('utf8'));
    return Array.isArray(decoded?.room_config?.agents) && decoded.room_config.agents.length > 0;
  } catch {
    return false;
  }
};

const ensureDispatchRule = async (trunk, agent, names) => {
  const rulesRaw = await callMcp('list_dispatch_rules', {});
  const list = Array.isArray(rulesRaw?.dispatch_rules)
    ? rulesRaw.dispatch_rules
    : Array.isArray(rulesRaw?.rules)
      ? rulesRaw.rules
      : Array.isArray(rulesRaw)
        ? rulesRaw
        : [];

  // Match by trunk_id appearing in the rule's trunk_ids list (LiveKit standard).
  const matches = list.filter((r) =>
    (r.trunk_ids || r.trunkIds || []).includes(trunk.id),
  );

  if (matches.length === 1) {
    const r = matches[0];
    const id = r.id || r.sip_dispatch_rule_id || r.dispatch_rule_id || r.rule_id;
    if (!ruleHasAgents(r)) {
      // Stale rule (created before the agents-on-create MCP shipped, or
      // by an old portal build). Retrofit it in place via the
      // `set_dispatch_rule_agents` MCP — this writes room_config.agents
      // so assign_agent_to_number's UPDATE path can find an entry.
      console.log(`[provision] retrofitting rule ${id} on trunk ${trunk.id} — empty room_config.agents`);
      try {
        await callMcp('set_dispatch_rule_agents', {
          rule_id: id,
          agents: [{
            agent_name: LIVEKIT_AGENT_WORKER,
            metadata: JSON.stringify({ agent_slug: agent.slug, auto_record: true }),
          }],
        });
        return { id, created: false, healed: true, hasAgents: true };
      } catch (e) {
        console.warn(`[provision] set_dispatch_rule_agents failed for ${id}:`, e.message);
      }
    }
    return { id, created: false, hasAgents: ruleHasAgents(r) };
  }
  if (matches.length > 1) {
    console.warn(`[provision] trunk ${trunk.id} has ${matches.length} dispatch rules — assign may fail`);
    const r = matches[0];
    const id = r.id || r.sip_dispatch_rule_id || r.dispatch_rule_id || r.rule_id;
    // Also retrofit if the first rule lacks agents — better than nothing
    // when we can't deduplicate.
    if (!ruleHasAgents(r)) {
      try {
        await callMcp('set_dispatch_rule_agents', {
          rule_id: id,
          agents: [{
            agent_name: LIVEKIT_AGENT_WORKER,
            metadata: JSON.stringify({ agent_slug: agent.slug, auto_record: true }),
          }],
        });
        return { id, created: false, healed: true, hasAgents: true };
      } catch {}
    }
    return { id, created: false, hasAgents: ruleHasAgents(r) };
  }

  // No rule for this trunk — create one with rule_type='individual' AND
  // the agents entry inline so assign_agent_to_number works immediately.
  //
  // Field set per create_dispatch_rule MCP inputSchema (updated cefb7dc):
  //   name, trunk_ids, rule_type, room_prefix, pin, randomize,
  //   hide_phone_number, metadata, agents
  //
  // Each agents[i].metadata carries the per-customer agent_slug; the
  // worker (dashboard-voice-agent) reads that to know which agent to spin
  // when a call lands on this trunk.
  const created = await callMcp('create_dispatch_rule', {
    name: names.ruleName,
    trunk_ids: [trunk.id],
    rule_type: 'individual',
    room_prefix: '',
    pin: '',
    randomize: false,
    hide_phone_number: false,
    metadata: JSON.stringify({ agent_slug: agent.slug, auto_record: true }),
    agents: [
      {
        agent_name: LIVEKIT_AGENT_WORKER,
        metadata: JSON.stringify({ agent_slug: agent.slug, auto_record: true }),
      },
    ],
  });
  const id = created?.id
          || created?.sip_dispatch_rule_id
          || created?.dispatch_rule_id
          || created?.rule_id
          || created?.dispatch_rule?.id;
  if (!id) throw new Error('create_dispatch_rule returned no ID: ' + JSON.stringify(created).slice(0, 200));
  return { id, created: true, hasAgents: true };
};

// -- Step 4b: Wire phone → agent via assign_agent_to_number -------------------
// Idempotent. On the .ai variant the dispatch rule must already exist (see
// ensureDispatchRule above). If assign still fails with "No (or multiple)
// dispatch rules", we make ONE retry after explicitly creating a rule so a
// transient list_dispatch_rules race doesn't strand the customer.
const wireNumberToAgent = async (user, trunk, agent, names) => {
  // 1) Make sure a single dispatch rule exists for this trunk.
  await ensureDispatchRule(trunk, agent, names);

  // 2) Call assign. If it still errors with the dispatch-rule complaint,
  //    create a rule and retry once.
  const doAssign = async () => assignAgentToNumber({
    phoneNumber: user.number_value,
    agent: agent.slug,
    autoRecord: true,
  });

  let out;
  try {
    out = await doAssign();
  } catch (e) {
    if (!/dispatch rule|agent_slug/i.test(e.message || '')) throw e;
    // Don't churn — delete_dispatch_rule isn't a real MCP tool and
    // update_dispatch_rule rejects list mutations. The only useful retry
    // is letting ensureDispatchRule re-find the rule, then re-issuing
    // assign in case it was a transient list_dispatch_rules race.
    console.warn('[provision] assign failed, re-issuing once after a fresh list:', e.message);
    await ensureDispatchRule(trunk, agent, names);
    out = await doAssign();
  }

  return {
    id: out.dispatch_rule_id || out.rule_id,
    oldSlug: out.old_slug,
    newSlug: out.new_slug,
    created: out.old_slug !== out.new_slug,
  };
};

// -- Main entrypoint ----------------------------------------------------------
export async function provisionInboundForUser(userId) {
  const r = await q(
    `SELECT id, name, company, username, email, phone, voice, agent_name,
            greeting, prompt, kb_company, number_value, twilio_sid, language,
            livekit_trunk_id, livekit_dispatch_id, agent_id, agent_slug, livekit_room_name
     FROM users WHERE id = $1`,
    [userId],
  );
  if (!r.rowCount) throw new Error('User not found');
  const user = r.rows[0];

  if (!user.number_value) {
    await setStatus(userId, 'failed', 'No phone number on user');
    throw new Error('User has no phone number — purchase a number first');
  }

  const names = namesFor(user);
  await setStatus(userId, 'in_progress');

  const log = [];
  try {
    // 1) Inbound trunk
    const trunk = await ensureTrunk(user, names);
    log.push(`${trunk.created ? '✓ created' : '↻ reused'} inbound trunk ${trunk.id}`);
    await setStatus(userId, 'in_progress', null, { livekit_trunk_id: trunk.id });

    // 2) Agent
    const agent = await ensureAgent(user, names);
    log.push(`${agent.created ? '✓ created' : '↻ reused'} agent ${agent.slug}`);
    await setStatus(userId, 'in_progress', null, { agent_id: agent.id, agent_slug: agent.slug });

    // 3) Start agent
    await startAgent(agent);
    log.push(`▶ started agent ${agent.slug}`);

    // 4) Wire the phone → agent. The helper now ensures a dispatch rule
    //    exists for the trunk first (required by dashboard.9278.ai variant
    //    of assign_agent_to_number) and retries once on the dispatch-rule
    //    complaint so a list_dispatch_rules race can't strand the customer.
    const rule = await wireNumberToAgent(user, trunk, agent, names);
    log.push(`${rule.created ? '✓ assigned' : '↻ confirmed'} phone → ${rule.newSlug} (rule ${rule.id})`);

    // 5) Per-agent language. Spec: never use set_number_language (cascade
    //    clones). Use set_agent_language directly on the agent. Always fire,
    //    even for en-US — explicit > implicit, and set_agent_language
    //    'en-US' is a clean reset (removes any leftover directive).
    const lang = user.language || 'en-US';
    try {
      await setAgentLanguage({ agent: agent.id, language: lang });
      log.push(`🌐 agent language → ${lang}`);
    } catch (e) {
      log.push(`⚠ set_agent_language(${lang}) failed: ${e.message}`);
    }

    // 6) Force the watcher's canonical template + sync prompt-version snapshot
    //    so the next call reads the new prompt immediately (Gotcha #1).
    await applyDefaultBehavior(agent.id);
    log.push(`✓ applied default behavior`);

    // 7) Verify with list_dispatch_routing — this is the canonical health check.
    const live = await getActiveAgentForNumber(user.number_value);
    if (!live?.agentExists) {
      log.push(`⚠ list_dispatch_routing says agent_exists=false — investigate`);
    } else {
      log.push(`✓ verified: ${user.number_value} → ${live.slug} (${live.name})`);
    }

    await setStatus(userId, 'ready', null, {
      livekit_dispatch_id: rule.id || null,
      livekit_room_name: names.roomName,
    });

    return {
      ok: true,
      log,
      trunkId: trunk.id,
      ruleId: rule.id,
      agentId: agent.id,
      agentSlug: agent.slug,
      roomName: names.roomName,
    };
  } catch (e) {
    const msg = e.message || String(e);
    log.push(`✗ ${msg}`);
    await setStatus(userId, 'failed', msg);
    throw new Error(msg);
  }
}

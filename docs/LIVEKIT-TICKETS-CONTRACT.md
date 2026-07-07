# LiveKit ⇄ Portal contract — Tickets & Local-officer routing

This is everything the **LiveKit agent side** needs so the two new features work.
The portal side (tables, endpoints, dashboard UI) is already built and live — you
do **not** change any portal code. You only add the agent-side tools + one SIP
transfer capability listed here.

> **No existing MCP tool was modified.** These are *new* agent tools that call
> plain HTTP endpoints on this portal. Add them wherever your agent's other
> tools (`schedule_meeting`, etc.) are registered.

---

## 0. Connection details

| | |
|---|---|
| **Portal base URL** | `http://134.119.214.215:9083` (swap for the domain once TLS is set) |
| **Auth header** | `X-Agent-Secret: 42d02177f215f235b9dc23ccec6b287137cbc5f8da8c04a4` |
| **Tenant resolution** | Every agent call must send `agent_number` = the DID the citizen dialled (the agent's own inbound number). The portal maps that DID → the RTO account that owns it. Aliases also accepted: `to`, `called_number`, `did`. |
| **Caller** | Send the caller's number as `caller_phone` (aliases: `from`, `ani`). |

All agent endpoints return `401` if the secret is missing/wrong and `404` if the
`agent_number` doesn't match any account.

---

## 1. Endpoints the agent calls

### a) Look the caller up at the START of every call — "talk ahead"
```
GET /api/agent/tickets/lookup?agent_number=<DID>&caller_phone=<ANI>&open_only=true
```
Returns:
```json
{
  "found": true, "count": 1, "open_count": 1,
  "latest": { "ticketNo": "TKT-2026-0001", "status": "in_progress",
              "subject": "Driving licence renewal", "category": "DL", ... },
  "tickets": [ ... up to 10, newest first ... ],
  "say": "Welcome back. You have an active ticket TKT-2026-0001 about Driving licence renewal, and it is currently in progress."
}
```
Use `say` verbatim as the opening line when `found` is true, then continue from
`latest.status`. If `found` is false, greet normally.

### b) Raise a ticket during the call
```
POST /api/agent/tickets
{
  "agent_number": "<DID>", "caller_phone": "<ANI>",
  "caller_name": "Ramesh Kumar",
  "category": "DL",                       // DL | RC | tax | permit | challan | road-incident | other
  "subject": "Driving licence renewal",
  "description": "DL expired last month, wants to renew",
  "vehicle_number": "TS09AB1234",         // optional
  "location": "Hyderabad",                // optional
  "call_id": "<livekit call id>"          // optional but recommended
}
```
Returns `{ "ok": true, "ticket_no": "TKT-2026-0001", "say": "I've registered your complaint. Your ticket number is TKT-2026-0001…" }`.
Read `say` (or the `ticket_no`) back to the caller.

### c) Update a ticket (optional — status/notes from the call)
```
POST /api/agent/tickets/update
{ "ticket_no": "TKT-2026-0001", "status": "resolved", "note": "...", "call_id": "..." }
```
`status` ∈ `open | in_progress | resolved | closed`.

### d) Find the local RTO officer to transfer to
```
GET /api/agent/officer/lookup?agent_number=<DID>&city=Hyderabad&region=Telangana&country=IN
```
(Any of `city` / `region` / `country` / free-text `location` may be sent; best
match wins, else the highest-priority active officer is returned.)
Returns:
```json
{ "found": true, "matched": true,
  "officer": { "name": "Officer Srinivas", "phone": "+914023456789", "city": "Hyderabad" },
  "dial": "+914023456789",
  "say": "Connecting you to Officer Srinivas in Hyderabad. Please hold." }
```
Then **transfer the call to `dial`** (see §3).

---

## 2. Agent tools to register (function-calling schemas)

```jsonc
{ "name": "lookup_caller_tickets",
  "description": "Call this FIRST on every inbound call to see if the caller already has a ticket. If found, greet with the returned 'say' text and continue from that ticket's status instead of starting over.",
  "input_schema": { "type": "object", "required": ["caller_phone"],
    "properties": { "caller_phone": {"type":"string"}, "open_only": {"type":"boolean"} } } }

{ "name": "raise_ticket",
  "description": "Create a ticket when the caller reports a new complaint or request (licence, registration, tax, permit, challan, road incident, etc.). Read the returned ticket_no back to the caller.",
  "input_schema": { "type":"object", "required":["description"],
    "properties": { "caller_name":{"type":"string"}, "category":{"type":"string"},
      "subject":{"type":"string"}, "description":{"type":"string"},
      "vehicle_number":{"type":"string"}, "location":{"type":"string"} } } }

{ "name": "update_ticket",
  "description": "Update an existing ticket's status or add a note (e.g. mark resolved).",
  "input_schema": { "type":"object", "required":["ticket_no"],
    "properties": { "ticket_no":{"type":"string"},
      "status":{"type":"string","enum":["open","in_progress","resolved","closed"]},
      "note":{"type":"string"} } } }

{ "name": "find_local_officer",
  "description": "When the caller asks to speak to a real RTO person for their location, call this to get the officer's phone number, then transfer the call to it.",
  "input_schema": { "type":"object",
    "properties": { "city":{"type":"string"}, "region":{"type":"string"},
      "country":{"type":"string"}, "location":{"type":"string"} } } }
```
> In each tool's HTTP call, inject `agent_number` (the DID) and `caller_phone`
> from the call context, and add the `X-Agent-Secret` header — the model does
> not need to see those.

---

## 3. THE ONE NEW LIVEKIT RULE YOU NEED — call transfer to the officer

The portal only *returns the number*. Actually moving the caller to a real
person is a LiveKit/SIP capability the agent must have. Add a transfer tool that
performs a **SIP REFER / warm transfer** to the E.164 number from
`find_local_officer.dial`:

- **Cold transfer (simplest):** `transfer_sip_participant` → REFER the caller's
  SIP leg to `sip:<dial>@<your-trunk>`; the agent drops once the officer answers.
- **Warm transfer (nicer):** agent dials the officer into the room first, does a
  one-line handoff, then leaves.

Whichever you pick, it must dial the number our endpoint returned. This is the
only piece that lives entirely on your side — tell me the tool name you register
for it and I'll reference it in the agent prompt, but no portal change is needed.

Outbound SIP to Indian PSTN must be allowed on your trunk for the officer numbers.

---

## 4. Agent prompt additions (drop into the RTO agent system prompt)

```
TICKETS:
- At the very start of every call, call lookup_caller_tickets with the caller's number.
  If a ticket is found, open with the returned 'say' line and continue from its status —
  do NOT ask them to re-explain from scratch.
- When the caller reports a new problem or request, call raise_ticket and tell them the ticket number.
- If you fully resolve it on the call, call update_ticket with status "resolved".

TALK TO A REAL OFFICER:
- If the caller asks to speak to a real RTO officer / person for their area, call find_local_officer
  with their city/state, then use your transfer tool to connect them to the returned number,
  saying the returned 'say' line first. If none is found, take a callback number in a ticket instead.
```

---

## 5. Quick test (no LiveKit needed)

```bash
S=42d02177f215f235b9dc23ccec6b287137cbc5f8da8c04a4
B=http://134.119.214.215:9083
DID=+918037683049           # the RTO agent's DID

# raise, then look up on the "next call"
curl -s -XPOST $B/api/agent/tickets -H "X-Agent-Secret: $S" -H 'Content-Type: application/json' \
  -d "{\"agent_number\":\"$DID\",\"caller_phone\":\"+919812345678\",\"category\":\"DL\",\"description\":\"renew DL\"}"
curl -s "$B/api/agent/tickets/lookup?agent_number=$DID&caller_phone=+919812345678" -H "X-Agent-Secret: $S"
curl -s "$B/api/agent/officer/lookup?agent_number=$DID&city=Hyderabad" -H "X-Agent-Secret: $S"
```
```

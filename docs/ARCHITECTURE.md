# Custody and consistency

```mermaid
flowchart TB
  UI[ui.ts] --> Local[server.ts loopback sessions]
  UI --> JWT[Gateway JWT authorizer]
  JWT --> Cloud[lambda.ts sub lookup]
  Local --> API[api.ts validation and projection]
  Cloud --> API
  API --> Core[core.ts pure applyCommand]
  API --> SQL[SQLite BEGIN IMMEDIATE]
  API --> DDB[dynamo.ts conditional transaction]
```

Each trusted network and SKU has one versioned document. SQLite uses ledger(p,k,v,ver) in WAL mode with a four-second busy timeout. DynamoDB uses strings PK = NETWORK#network#ITEM#sku and SK = STATE, EVENT#zero-padded-version#UUID or IDEM#actor#key. Event time is UTC. Version ordering survives clock skew. Membership uses NETWORK#network with MEMBER#sub and a unique ALIAS#actor reservation. The static site directory and role map are versioned with the code. Only operator-assigned immutable aliases are supported. Never recycle an alias in an existing namespace.

```mermaid
sequenceDiagram
  participant A as Asha
  participant D as Ledger
  participant B as Kabir
  A->>D: Read open v2
  B->>D: Read open v2
  A->>D: Conditional commit v3 plus event and receipt
  B->>D: Conditional commit expecting v2
  D-->>B: Conflict
  B->>D: Check own receipt then reload
  D-->>B: Offer claimed, 30 available
```

Either volunteer may win. The server validates authentication and resolves membership on every call. A strictly parsed, fixed-order body including rev, method and path produces the SHA-256 intent hash. An identical retry returns only that actor's original compact outcome. Ownership is immutable. Changed input under a used key conflicts. The document replace, immutable event and receipt use distinct keys in one transaction. Losing writers recompute on current state with the original revisions. Jittered retries stop after six attempts or a five-second retry window, subject to outstanding SDK timeouts. A failed response after commit can be recovered by replay. No automatic fallback to SQLite.

```mermaid
flowchart TD
  A[70 reserved] --> B{First commit}
  B -->|edit to 40| C[60 available and 40 reserved]
  C --> D[Reject stale pickup]
  B -->|pickup| E[30 available and 70 travelling]
  E --> F[Edit leaves 40 assigned and 30 held]
  F --> G{Plan accepted and gap sufficient}
  G -->|yes| H[40 River and 30 Park]
  G -->|no| I[Hold for new plan or physical return]
```

Pledges transition once to received or withdrawn. An offer stays open until revoked, claimed or invalidated by incompatible stock or demand. No wall-clock expiry. A claim reserves the whole offer. A run can cancel only before pickup. Each stop progresses from en route to arrived to received. Arrival keeps goods in transit. A changed quantity clears that arrival. Reductions release newest reservations first, then newest undelivered stops by creation version. A filled destination invalidates an incompatible plan and increments run revision. Declining releases no goods. A completed run has no loose goods and all remaining stops confirmed.

Per source and SKU, received = available + reserved + transit + delivered. For each picked run, picked = returned + loose + all stop quantities. Transit includes loose and every unconfirmed stop. Outstanding = target minus confirmed. Gap subtracts reservations and assigned transit from outstanding. A covered request can have positive outstanding. Invariants run before every commit.

Distance uses radius 6371 km. Urgency scores 30/70/100, shortage is 100 × gap/target, proximity falls linearly to zero at 30 km. Sort full score descending, then oldest request, shortest distance and stable IDs. Weather omitted.

New records stop at 300 combined donations, offers, needs and runs or 115000 serialized bytes. A run permits up to 12 current stops. All writes stop at 250000 bytes, including edits. Headroom reduces risk but cannot guarantee space under pathological repeated splitting. Archive closed records before reaching limits. Seeded snapshots precede the event stream. One hot item serializes changes, and rewriting it costs more as it grows. At scale separate balances, request counters, runs and stops, condition every participating revision and split large reductions into fenced reconciliation steps. Retain receipt and event keys for deduplication and history.

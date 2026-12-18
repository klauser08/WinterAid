# API v1

Base `/api/v1`. GET `/health` returns `{"ok":true}`. Locally POST `/session` with plain body `story/asha` for a tab token. Networks are story and city. Aliases are lead, donor, asha, kabir, river, park and city-only hill. Cloud uses Cognito access tokens. Send `Authorization: Bearer <token>`.

All other routes start `/items/{sku}/` where sku is blankets or jackets. GET `state` includes user, alias, version, directory and authorized arrays. Lead sees total, stock, matches and all runs. Donors get own donations, managers get own needs and incoming stops, volunteers get open offers and own runs. GET `events?limit=30&cursor=...&id=...` is lead-only. Response `{data,cursor}` is newest first. Limit 1–100 applies before optional exact run, request or donation filtering. Continue until cursor is empty even for an empty page.

POST to each action below with JSON ≤4096 bytes and `Idempotency-Key` of 8–100 letters, digits, underscores or hyphens. UUID recommended. Reuse only for retries of the same intent. Fields are required unless marked ?. Unknown fields fail. Use positive integer quantities up to 10000. Edit target may be zero. Reason and optional note are trimmed to 1–240 characters. Use normal, high or critical urgency.

|Action|Actor|JSON keys|
|---|---|---|
|pledge|donor|hub, qty|
|withdraw / receive|owner / lead|id, rev of donation|
|request|manager|site, target, urgency, note?|
|edit|own manager|id, rev of need, target, urgency?, reason|
|publish|lead|hub, need, qty, rev of need|
|revoke / claim|lead / volunteer|id, rev of offer|
|pickup / cancel|assigned volunteer|id, rev of run|
|propose|lead|id, rev of run, need, qty, reason|
|accept / decline|assigned volunteer|id, rev of run|
|arrive / confirm|driver / destination manager|id, rev of run, stop, qty|
|return|lead|id, rev of run, qty, reason|

Each slash-separated action has its own endpoint. One pending plan per run makes run revision the proposal precondition. Incoming rows expose run and its current rev. Whole stop confirmations require the exact quantity.

```http
POST /api/v1/items/blankets/receive
Authorization: Bearer <session>
Idempotency-Key: receive-demo-001
Content-Type: application/json

{"id":"gift","rev":1}
```

Illustrative 200 body with shortened correlation

```json
{"correlation":"abc12345","version":1,"action":"receive","qty":100,"run":"","need":"","gift":"gift","hub":"north","record":"gift"}
```

Publish `{"need":"river","hub":"north","qty":70,"rev":1}`. Use the returned record in `claim` as `{"id":"<offer UUID>","rev":1}`. A second volunteer using a different key receives 409

```json
{"status":409,"error":"Pickup claimed. 30 blankets available at North Hub. Refresh offers."}
```

400 malformed request or key, 401 missing session, 403 role or ownership, 404 absent path or record, 409 conflict, 422 schema or business value, 503 service failure. Gateway may throttle with 429. Refresh for 409, correct input for 422 and retain the key on network failures. Successful correlation values join API responses, events and Lambda logs.

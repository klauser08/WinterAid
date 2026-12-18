# Walk a teammate through WinterAid

Start at the role switcher in ui.ts. Pickups renders only open offers. Claim calls send with the offer ID and rev. The tab retains a UUID while the outcome is unknown. server.ts resolves the session, or lambda.ts reads the immutable membership using the verified Cognito subject. api.ts parses the action, checks the intent receipt and reads state. core.ts verifies the volunteer, checks the open offer, stock and gap, then creates a reserved run. SQLite or dynamo.ts commits all three records. A second contender gets the current available quantity. Run `npm run demo:race` to verify one success and nineteen conflicts.

For the reroute, follow edit in core.ts. The reduction first frees reservations. Excess on undelivered stops becomes loose. The manager loses the ability to confirm stale arrivals. Meera proposes a destination. Acceptance verifies the run revision, owner and remaining need, then creates another stop. The driver marks arrival. Only that shelter can confirm. Follow [the rehearsal](DEMO.md) in fresh contexts and compare Activity with both managers. `npm run test:integration` includes partial acceptance, decline and a physical return.

## Five questions

1. **Why can two volunteers see the same offer?** Publication does not reserve stock. The conditional state version serializes claims. A second writer must check the latest status even if plenty of stock remains.
2. **What if a phone loses its reply?** Retry the same action with the same key and payload. The receipt is atomic with the version and event. A different body conflicts. If storage was cleared, inspect current state before making a new pledge.
3. **Can Park fill up mid-proposal?** Yes. Incompatible proposals are withdrawn when the gap drops. An old acceptance conflicts. Goods stay with the driver until another plan or counted return.
4. **Why is a covered request still outstanding?** Reserved and travelling goods reduce the gap. Only a confirmed receipt reduces outstanding. An arrival alone leaves the driver responsible.
5. **What limits throughput?** The per-item document serializes writes and each commit rewrites the document. The demo bounds new records and bytes. A larger service would partition balances and runs and coordinate revisions across records. SQLite concurrency results cannot establish DynamoDB throughput.

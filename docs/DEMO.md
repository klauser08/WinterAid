# The last 100 blankets

Use synthetic data only. For a fresh rehearsal open a new PowerShell in the root. This creates a separate local store and leaves earlier runs untouched. Stop this server with Ctrl+C and repeat the block for each reset.

```powershell
$env:WINTER_DB="take-$([guid]::NewGuid()).db"
$env:PORT='4174'
npm run demo:seed
npm run dev
```

Open http://127.0.0.1:4174/ in five independent browser profiles. Choose The last 100 blankets and Blankets in each. Use coordinator Meera, Asha, Kabir, River manager and Park manager. For cloud use separate Cognito sessions and isolated stacks. No local race button is present. `npm run demo:race` exercises 20 real clients on an independent ephemeral server. Never splice that run into a different run as evidence.

|Time|Actions for a 2:40 take|
|---|---|
|0:00–0:15|Meera → Centres. Show pledge and zero stock.|
|0:15–0:35|Receive 100, confirm physical count. Overview → Dispatch → Why this match? Publish first offer for River.|
|0:35–1:00|Both phones refresh Pickups. Click Claim 70 together before refresh. Show losing conflict and winning My runs. Meera refreshes Overview.|
|1:00–1:30|Winner picks up 70. River refreshes Needs → Edit target → 40, reason “Revised headcount”. Show preview and Save target. Meera refreshes Overview.|
|1:30–1:55|Enter “Park still needs 40”, Suggest Park Shelter. Winner refreshes My runs, accepts, arrives at River. River refreshes and confirms 40. Winner refreshes and arrives at Park. Park refreshes and confirms 30. Use cuts between accounts.|
|1:55–2:15|Show Activity and reconciliation. Dispatch shows a possible ten. Do not publish.|
|2:15–2:40|Show the Activity claim ID. In a second terminal with the same WINTER_DB run node audit.ts and match that ID. Show the SAM validation result. Label the shot Local AWS open-source tools.|

For the second case, stop after Claim. River edits before pickup. The preview releases 30. Refresh Overview for 60 available and 40 reserved. The winner now sees Pick up 40. An old 70 confirmation conflicts. Edit to zero to cancel. For fallback after pickup, decline a proposal and use Physical return only after counting the loose goods back at North Hub.

## Voiceover

**0:00** A volunteer team in Varanasi has a promise of one hundred blankets. Two shelters need a hundred and ten. Before anyone can promise a delivery, the team needs to know what actually reached the collection centre.

**0:15** Meera counts the blankets at North Hub and confirms the pledge. Now a hundred are available. River needs seventy and Park needs forty. River comes first because its request is critical, the entire target remains open and the hub is nearby. Meera publishes one pickup.

**0:35** Asha and Kabir can both see it. Watch their phones as they try to claim the same seventy blankets. One volunteer gets the run. The other sees how much remains at North Hub. The coordinator can account for every blanket, with thirty available and seventy reserved.

**1:00** The winner collects seventy. Now River revises its count to forty. Look at the preview. Had the blankets stayed at the hub, thirty would become available immediately. But the driver already has them. Forty are still going to River and thirty are waiting for instructions in the same vehicle.

**1:30** Meera suggests Park for the extra thirty. The volunteer reviews the reason and accepts. Each shelter sees only its own incoming delivery. Arrival is one step. The manager counts the goods and confirms the exact quantity at each stop.

**1:55** Here is the history of that change. One hundred received equals thirty available and seventy delivered. Nothing remains reserved or on the road. Park still needs ten. Dispatch can arrange a follow-up if another volunteer is available.

**2:15** We use the open-source AWS SDK for JavaScript to encode each change as DynamoDB items. Here is the same claim ID in the audit. The SDK decodes those records and we check the receipts and totals. SQLite commits the changes on this laptop. SAM validates our cloud template locally. No cloud services were deployed.

## Verify the recording

Stop the server with Ctrl+C after the final receipt. Run the following in that same PowerShell window to reuse WINTER_DB. Install AWS SAM CLI for the optional template lint step.

```powershell
npm run build
node audit.ts
sam validate --lint --region ap-south-1
```

The audit covers the original blankets scenario from a fresh database. It checks internal consistency and does not certify against malicious edits. The isolated race test also demonstrates the same audit without touching the preview.

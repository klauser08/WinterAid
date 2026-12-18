# WinterAid | The last 100 blankets

**AWS Winter Hacks 2026 · Blanket Run** · Runs locally without an AWS account, card or cloud deployment.

A small Varanasi team can see what was physically received, who holds it and what remains unassigned. When a shelter changes its count mid-trip, the driver keeps custody until another destination accepts the goods or the hub counts them back in. All identities and locations are synthetic. This prototype has no official affiliation or real beneficiary data.

![Coordinator after the pledge receipt](docs/board.png)

[Volunteer route change on a phone](docs/route.png) · [Demo script](docs/DEMO.md) · [Verification](docs/TEST_RESULTS.md) · [AWS instructions](docs/AWS.md)

## Payment-free AWS demonstration

The [event brief](https://www.wemakedevs.org/aws/winter) permits local AWS open-source tools. The [AWS SDK for JavaScript v3](https://github.com/aws/aws-sdk-js-v3) converts all three ledger records to DynamoDB attribute values before SQLite commits. The local server decodes them on read. Run `npm run demo:race` for a fully automated, isolated proof. After a manual run, use `npm run demo:audit` with the same `WINTER_DB` in another terminal. Compare the claim ID with Activity. No cloud account or payment details are required. See docs/DEMO.md.

## Five-minute local start

Use Node 24.22 or later in the 24 LTS line and npm 11 on Windows or Linux. No credentials or external database are needed.

```powershell
npm ci
npm run demo:seed
npm run dev
```

Open http://127.0.0.1:4173/ using that exact hostname. The server accepts loopback requests only. Seeding is optional and inserts missing datasets. Node's built-in SQLite can emit an experimental warning on some versions. Restart dev after changing source. Stop it with Ctrl+C.

Use separate profiles or independent browser contexts for Meera, Asha, Kabir and each shelter. Select identities at the top. Dev can pledge or withdraw. Meera receives in Centres, publishes River's 70 in Dispatch and supervises Activity. Race both volunteers on Claim. The winner uses My runs. Try changing River to 40 before pickup, then repeat on fresh data after pickup. In the latter case dispatch suggests Park, the winner accepts and marks arrivals, and each manager confirms. Park's last ten remain open. See [rehearsal and safe reset](docs/DEMO.md).

Choose City network for two hubs, three shelters, mixed stock and a pending route change. The item menu changes the entire view. Counts never combine jackets with blankets.

## How it works

```mermaid
flowchart LR
  Browser -->|local| Node --> SQLite
  Amplify --> SPA
  SPA -->|code + PKCE| Cognito
  SPA -->|access JWT| Gateway --> Lambda --> DynamoDB
  Lambda --> CloudWatch
```

Strict TypeScript, native DOM and CSS, Zod validation and esbuild keep the single-package project small. Both adapters use the same pure transitions. Only cloud code uses DynamoDB and Cognito. Hosting requires stack outputs. No deployment has been verified.

The heuristic combines urgency, fraction still unassigned and approximate Haversine proximity using weights 35, 25 and 10 divided by 70. No weather or live tracking. Human dispatch chooses the quantity. The board polls about every seven seconds while visible and idle. Whole receipts and a bounded operations document suit a small demonstration. No production scale, offline queue or medical assessment is implied.

## Checks

```powershell
npm run typecheck
npm run lint
npm test
npm run test:integration
npx playwright install chromium
npm run test:e2e
npm run demo:race
npm run build
npm run infra:validate
npm run verify
```

Windows uses Edge if installed. Linux CI installs Chromium with dependencies. Tests start their own isolated servers on ephemeral ports or 4189. The race command selects a single HTTP test and prints responses. Verify combines typecheck, lint, all Vitest checks, browsers, build and static infrastructure validation. Install SAM separately for full validation. Run build before standalone infra checks. Generated bundles live in dist. The hosted SPA fails closed without cloud configuration.

[Design](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Team guide](docs/TEAM_GUIDE.md) · [Submission](docs/SUBMISSION.md) · [Dependency credits](THIRD_PARTY.md) · [Notices](NOTICES.txt)

Original code and SVG created with ChatGPT planning and Codex implementation assistance. No existing relief application was copied.

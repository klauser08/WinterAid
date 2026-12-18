# Verification on December 18, 2026 IST

Windows PowerShell, Node 24.22.3, npm 11.6.2 installed in work, Vitest 5.1.2 and Playwright 1.66.1 using installed Edge. The first tests ran before repository creation.

|Command|Observed|
|---|---|
|npm ci --no-audit|184 packages installed from lockfile. ESLint 9 deprecation warning.|
|npm run demo:seed / npm run dev|Local database created. Health returned ok on 127.0.0.1 port 4173 after launching outside sandbox.|
|npm run verify|Passed typecheck, lint, tests, browsers, build and static template checks. SAM CLI check explicitly skipped.|
|npm test|17 passed, 0 failed, 0 skipped. Three core tests, 12 HTTP tests and two mocked cloud checks.|
|npm run test:integration|12 passed separately against real loopback HTTP and SQLite.|
|npm run demo:race|One selected test passed. Eleven other HTTP tests excluded by name. 20 claims, one success, 19 conflicts.|
|npm run test:e2e|2 passed. Five separate contexts, 1440, 390 and 360 px widths, route change, receipt, offline recovery, additional donor and city scenario.|
|npm run build|Lambda and static SPA bundles emitted. Hosted SPA needs real stack outputs.|
|npm run infra:validate|Static YAML and bundle assertions passed. Standalone cfn-lint against ap-south-1 also exited 0 via isolated Python console entry point.|

[Desktop](board.png) and [phone](route.png) captures are from the real local UI. Edge initially failed inside the Windows sandbox. Running headless outside it exposed an ambiguous Reason locator. The test now targets the proposal input. No console exceptions or horizontal overflow were observed at checked points. These checks do not certify WCAG conformance or physical phone compatibility.

The story began at zero received. Receipt made 100 available against 110 unassigned. Claim left 30 available and 70 reserved. Pickup left 70 in transit. The edit detached 30 while 40 remained assigned. Split receipts left 30 available, 0 reserved, 0 travelling, 70 delivered and Park short 10. Before pickup the edit instead left 60 available and 40 reserved. The stale pickup failed. Tests cover duplicate receipts, reopen after closing the database, access checks, multi-run reductions, version collisions, injected ambiguous commit and the competing pickup, cancellation, offer and destination changes.

**AWS and emulation** No DynamoDB emulator, live service tests, hosting or deployment ran. The SDK request shape and fail-closed Lambda checks use test doubles. Conditional rollback and real DynamoDB contention are pending operator approval under cloud:test. Cloud execution has not been verified. See GitHub Actions for Linux checks. No measured performance or availability claims.
Follow-up on December 18, 2026. Workspace CLI installation succeeded and npm run infra:validate passed with real SAM 1.175.0 lint for ap-south-1. No live AWS testing.
Payment-free revision, 18 December 2026. All 17 Vitest tests and 2 browser workflows passed again, along with lint, typecheck, build and SAM lint. The HTTP race now audits a fresh on-disk story through the open-source AWS SDK. No AWS cloud service or sandbox was used.

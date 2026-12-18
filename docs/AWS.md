# AWS operator runbook

**Pending deployment.** No account was inspected. Only run with explicit permission for identity inspection, costs, IAM creation, external hosting and demo accounts. Use a dedicated sandbox, an approved short-lived AWS CLI v2 SSO profile, SAM CLI, Node 24 and PowerShell 7. Confirm service availability and policy in Mumbai. A Builder Center profile alone grants no deployment rights.

Design references include [DynamoDB transaction semantics](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html), [Lambda runtimes](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtimes.html), [JWT authorizers](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-jwt-authorizer.html), [SAM](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/what-is-sam.html) and [manual Amplify deployment](https://docs.aws.amazon.com/amplify/latest/userguide/manual-deploys.html).

## Bootstrap

Create a small AWS Budget and alerts before deploying. Alerts can lag and do not cap spend. Costs may include hosting, Cognito active users, API requests, Lambda time, logs, S3 artifacts, DynamoDB storage and transactional reads and writes. Stop polling when finished. Use only synthetic records. The stack uses on-demand capacity, seven days of logs, 12 requests per second and burst 30. It needs no NAT or provisioned capacity.

Run each block separately and stop on errors. The first block creates an empty manual Amplify app and branch to reserve an origin. No build or Git connection is needed. Keep output and identity details private.

```powershell
$env:AWS_PROFILE='winter-sandbox'
$env:AWS_REGION='ap-south-1'
aws configure sso --profile winter-sandbox
aws sso login --profile winter-sandbox
aws sts get-caller-identity
npm ci
npm run build
sam validate --lint --region ap-south-1
$stack='winteraid-story'
$env:NETWORK='story-001'
$domain='winteraid-'+[guid]::NewGuid().ToString('N').Substring(0,12)
$app=(aws amplify create-app --name $stack --platform WEB --output json | ConvertFrom-Json).app
aws amplify create-branch --app-id $app.appId --branch-name main --no-enable-auto-build
$origin='https://main.'+$app.defaultDomain
```

Review the change set and approve only the intended new resources. The packaged Lambda already contains its SDK and has no SQLite dependency. Deploy the root template directly. Do not run another dependency build over dist/api. Use a unique stack, domain and app for another independent story.

```powershell
sam deploy --template-file template.yaml --stack-name $stack --region ap-south-1 --resolve-s3 --capabilities CAPABILITY_IAM --confirm-changeset --parameter-overrides "Origin=$origin" "Domain=$domain" "Network=$env:NETWORK"
$out=aws cloudformation describe-stacks --stack-name $stack --query 'Stacks[0].Outputs' --output json | ConvertFrom-Json
foreach($o in $out){Set-Item -Path ('Env:'+$o.OutputKey) -Value $o.OutputValue}
$env:TABLE=$env:Table
$env:WINTER_ALLOW="seed@$env:TABLE@$env:NETWORK"
npm run cloud:seed
```

On Linux export TABLE from Table explicitly. All environment variables are process-local. Seeding writes two STATE items atomically only if absent. No reset route exists. The operator should independently cross-check Stack Outputs before authorizing each command.

## Accounts

In the new Cognito pool create username-only users manually. Select **Don't send an invitation**, supply a unique strong temporary password privately and skip email and phone. Use winter-lead, winter-donor, winter-asha, winter-kabir, winter-river and winter-park. Never put a password in a command, build config, screenshot or Git. Check identities before attaching roles. The operator script reads each username with admin-get-user and conditionally binds its sub and alias in the ledger. Never reassign a sub or reuse an alias. Complete first-login password changes privately in separate profiles.

```powershell
$env:WINTER_ALLOW="member@$env:TABLE@$env:NETWORK"
foreach($alias in 'lead','donor','asha','kabir','river','park'){
  node cloud.ts member $alias
  if($LASTEXITCODE){throw 'Check pool and existing membership'}
}
$env:WINTER_ALLOW="smoke@$env:TABLE@$env:NETWORK"
npm run cloud:smoke
$env:WINTER_ALLOW="test@$env:TABLE@$env:NETWORK"
npm run cloud:test
Remove-Item Env:WINTER_ALLOW
```

Smoke checks health, anonymous denial and existence of state. The separate test creates a random test partition and checks conditional rollback and racing writers through the real SDK. It retains that data for review. Neither proves a signed-in workflow. No AWS tests ran during local development.

## Host

Configure a 200 rewrite in Amplify Hosting under Rewrites and redirects using source `</^[^.]+$|\.(?!(css|js|txt|png|svg|ico|json|map)$)([^.]+$)/>` and target `/index.html`. The app uses root URLs. Ensure static files keep their own MIME types. The exact HTTPS origin without a trailing slash must match CORS. Cognito callback and logout each add one slash. Only public client configuration enters the SPA.

```powershell
foreach($key in 'Endpoint','ClientId','Authority','Hosted'){
  if(!(Get-Item "Env:$key").Value){throw "Missing $key"}
}
npm run build
$zip=Join-Path $env:TEMP ("winter-"+[guid]::NewGuid()+".zip")
Compress-Archive -Path dist/web/* -DestinationPath $zip
$job=aws amplify create-deployment --app-id $app.appId --branch-name main --output json | ConvertFrom-Json
Invoke-WebRequest -Method Put -Uri $job.zipUploadUrl -InFile $zip -ContentType 'application/zip' | Out-Null
aws amplify start-deployment --app-id $app.appId --branch-name main --job-id $job.jobId
aws amplify get-job --app-id $app.appId --branch-name main --job-id $job.jobId --query 'job.summary.status'
$origin
```

Keep the signed upload URL private. On SUCCESS open the origin. A login loop suggests a wrong client, origin or issuer. Check the pool domain and PKCE callback. A 403 suggests absent membership. A 503 suggests missing state, IAM, throttling or configuration. Inspect only sanitized logs. Never switch to local mode to cover a cloud error.

Run both variants in DEMO.md using separate disposable stacks. Confirm persistence by reloading from a different signed-in session. Capture a successful response correlation in Activity, a matching structured Lambda line in /aws/lambda/<stack>-api, and the matching EVENT key under NETWORK#story-001#ITEM#blankets. Crop all browser headers, pool IDs, account numbers, tokens, signed URLs, usernames and unrelated resources. Record only actual evidence.

## Cleanup after separate approval

Review identifiers, back up required evidence, then remove the disposable app and stack only if authorized. The ledger has Retain policies. Logs and pool are deleted with the stack. Inspect remaining deployment artifacts, local ZIP, budget and shared SAM bucket. Never delete a shared bucket.

```powershell
aws amplify delete-app --app-id $app.appId
sam delete --stack-name $stack --region ap-south-1
aws dynamodb describe-table --table-name $env:TABLE --query 'Table.TableStatus'
# Only after explicit authorization to destroy this exact retained table
aws dynamodb delete-table --table-name $env:TABLE
aws sso logout
```

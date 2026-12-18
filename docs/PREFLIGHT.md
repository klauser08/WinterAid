# Optional cloud planning (outside the payment-free demo)

## Estimated cost in USD

One rehearsal month, six synthetic users visible for four hours each, one small stack, one static manual deployment. Every seven seconds yields about 12,343 state polls. Allow 20,000 total API requests including refreshes, history and preflight traffic. Assume a small ledger and 200 ms average billed duration, an estimate not a benchmark.

|Component|Usage and rate|USD|
|---|---|---:|
|HTTP API|20,000 at $1.05 per million|0.021|
|Lambda|20,000 at $0.20 per million plus 1,000 GB-s at $0.0000166667|0.021|
|DynamoDB|100,000 strong read units and 20,000 write units including transaction overhead at $0.1425 and $0.71 per million|0.028|
|CloudWatch|0.10 GB ingestion at $0.67/GB|0.067|
|Amplify|0.50 GB served at $0.15/GB, no hosted build|0.075|
|Cognito|6 Essentials monthly active users at $0.015 before free allowances|0.090|
|Small storage and requests|Allowance for logs, ledger, static files and deployment artifacts|0.020|
|Estimated subtotal|Before tax, credits, free allowances and additional transfer|0.322|

Allow $1 for the small rehearsal and consider a $5 alert before deployment. Neither is a cap. Extra data transfer, larger documents, retries, repeat stacks, persistent polling, public traffic and retained table or artifact storage can cost more. Close tabs after recording. Confirm billing status before provisioning. See AWS.md for resources and teardown. Do not enable paid WAF, custom domains, SMS or provisioned capacity for this estimate.

Rates checked from the [AWS public price list](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/index.json) using the ap-south-1 files for AmazonApiGateway, AWSLambda, AmazonDynamoDB, AmazonCloudWatch, AWSAmplify, AmazonCognito and AmazonS3.

# THAWTRACE AWS Architecture & Deployment Guide

> **Mode Separation:** THAWTRACE runs in **DEMO MODE** (synthetic data stored locally in browser IndexedDB) by default. AWS mode is strictly opt-in via server-side environment variables. The UI **never** claims AWS is connected unless a live configured AWS API Gateway `/health` endpoint returns HTTP `200 OK`.

> **Data Notice:** Nothing is provisioned automatically. Do not upload real patient or regulated shipment data into an uncertified sandbox. Use synthetic test data only. No Firebase, Firestore, Supabase, or Google Cloud databases are used anywhere in THAWTRACE.

---

## Architecture Overview

```text
Browser (Next.js App)
  │  lib/aws-client.ts (no AWS SDK, no credentials)
  ▼
Next.js Server-Side Proxy (SSR)
  ├── GET /api/aws/status          (checks THAWTRACE_GATEWAY_URL + optional Bearer /health probe)
  └── GET|POST /api/aws/[...path]  (allowlisted route proxy, 300 KB body cap, 15s timeout)
  │  Authorization: Bearer <JWT>
  ├── Amazon Cognito (User Pool + public PKCE App Client + thawtrace/workspace Resource Server)
  ▼
Amazon API Gateway (HTTP API v2)
  │  JWT Authorizer (Cognito ap-southeast-2 Issuer + App Client Audience + thawtrace/workspace)
  │  Throttling (20 burst / 10 RPS) + CloudWatch 5xx Alarm (DetailedMetricsEnabled: false)
  ▼
AWS Lambda (Node.js 22, AWS SDK for JavaScript v3, JSON CloudWatch logs)
  ├── index.registry      → Shipments, Assets, Profiles, Assignments, Workspace, Health
  ├── index.readings      → Sensor ingestion & readings retrieval
  ├── index.sensortrust   → Real-time SENSORTRUST quality/anomaly analysis
  ├── index.incidents     → Incident creation + structured SNS notification
  ├── index.cascade       → Deterministic UTC interval-overlap reconstruction
  ├── index.custody       → SHA-256 hash-linked custody ledger
  ├── index.evidence      → Private S3 pre-signed PUT/GET URLs (120s expiry)
  └── index.reports       → Forensic JSON report generation to S3 + pre-signed GET URL
  │
  ├── Amazon DynamoDB (single table: pk=sha256([iss, sub]), sk=kind#id, SSE enabled, PITR off for MVP)
  ├── Amazon S3 (private bucket, Block Public Access, versioning + 30d noncurrent lifecycle, AES-256, TLS-only)
  ├── Amazon SNS (encrypted topic for incident alerts & API Gateway 5xx CloudWatch alarm)
  └── Amazon CloudWatch (8 Lambda LogGroups with explicit 14-day retention)
```

---

## Prerequisites

- **Node.js** `>= 22`
- **pnpm** (or npm)
- **AWS SAM CLI** (`sam --version`)
- **AWS Account** with an IAM deployment role authorized to create CloudFormation/SAM stacks (API Gateway, Lambda, DynamoDB, S3, SNS, CloudWatch, IAM)
- **Amazon Cognito** (provisioned by `aws/template.yaml`) issuing OAuth 2.0 Authorization Code + PKCE JWT access tokens with:
  - Email/password login (no SMS MFA)
  - Resource Server `thawtrace` with scope `thawtrace/workspace`

---

## Environment Variables

### Next.js Server-Side (never expose to browser)

| Variable | Required | Description |
| --- | --- | --- |
| `THAWTRACE_GATEWAY_URL` | For AWS mode | API Gateway endpoint output from SAM deploy (no trailing slash), e.g. `https://abc123.execute-api.ap-southeast-2.amazonaws.com` |

No `NEXT_PUBLIC_*` AWS credentials, access keys, or secret keys are used or permitted.

### Lambda Runtime (injected automatically by `aws/template.yaml`)

| Variable | Source |
| --- | --- |
| `TABLE` | `!Ref Records` (DynamoDB table name) |
| `BUCKET` | `!Ref Evidence` (private S3 bucket name) |
| `TOPIC` | `!Ref Notifications` (SNS topic ARN) |

---

## Deployment Instructions

1. **Install dependencies and bundle Lambda handlers (from repository root):**

   ```bash
   pnpm exec esbuild aws/index.ts \
     --platform=node \
     --target=node22 \
     --bundle \
     --outfile=aws/dist/index.js
   ```

2. **Validate, build, and deploy the SAM stack (from `aws/`):**

   ```bash
   cd aws
   sam validate --lint
   sam build
   sam deploy --guided --capabilities CAPABILITY_IAM
   ```

   Provide `CallbackUrl` and `LogoutUrl` if deploying to a domain other than `http://localhost:3000/app`.

3. **Capture stack outputs:**

   `sam deploy` outputs:
   - `Endpoint` → set as `THAWTRACE_GATEWAY_URL` on the Next.js SSR host (no trailing slash)
   - `TableName` → DynamoDB table name
   - `BucketName` → private S3 evidence bucket
   - `TopicArn` → SNS topic ARN (subscribe QA/ops responders and confirm subscription)

4. **Deploy Next.js in SSR mode (not static export):**

   The server-side proxy routes (`/api/aws/status` and `/api/aws/[...path]`) require a Node.js/SSR runtime so `THAWTRACE_GATEWAY_URL` stays strictly server-side.

---

## Security & Least-Privilege IAM

- **Tenant isolation:** Every DynamoDB partition key is `sha256(JSON.stringify([jwt.claims.iss, jwt.claims.sub]))`.
- **Least-privilege IAM:** Each Lambda function receives only the exact actions and resource ARNs required:
  - Read-only functions (`Cascade`, `SensorTrust`): `DynamoDBReadPolicy` only.
  - Mutating registry/readings/custody functions: `DynamoDBReadPolicy` + `dynamodb:PutItem` on `Records.Arn`.
  - `Incidents`: DynamoDB read/write + `SNSPublishMessagePolicy` scoped to `Notifications`.
  - `EvidenceApi`: `s3:PutObject` & `s3:GetObject` scoped strictly to `originals/*`.
  - `Reports`: DynamoDB read + `s3:PutObject` & `s3:GetObject` scoped strictly to `reports/*`.
- **Encryption:** DynamoDB SSE enabled + Point-in-Time Recovery; S3 AES-256 encryption + Versioning + Block Public Access + TLS-only bucket policy; SNS KMS encryption (`alias/aws/sns`).
- **Pre-signed S3 URLs:** 120-second expiry, `ChecksumSHA256` verification, `IfNoneMatch: *` on upload, and `ResponseContentDisposition: attachment` on download.
- **No browser credential leakage:** Bearer tokens entered in **Settings → Test AWS connection** are held in memory only and never persisted to `localStorage` or IndexedDB.

---

## API Contract

All API Gateway endpoints require a valid Cognito JWT with scope `thawtrace/workspace`. Responses use `{ "data": T }` on HTTP `200` and `{ "error": string }` on `4xx`/`5xx`.

| Method | Path | Request / Notes | Response `data` |
| --- | --- | --- | --- |
| `GET` | `/health` | Authenticated health probe | `{ ok: true }` |
| `GET` | `/workspace` | Full tenant workspace snapshot | `DB` |
| `GET` | `/shipments` | List shipments | `Ship[]` |
| `POST` | `/shipments` | Zod `shipment` (requires existing profile & assets) | `Ship` |
| `GET` | `/shipments/{id}` | Single shipment | `Ship` |
| `GET` | `/assets` | List assets | `{ id, type }[]` |
| `POST` | `/assets` | `{ id, type }` | `{ id, type }` |
| `POST` | `/profiles` | Zod `profile` | `Profile` |
| `POST` | `/assignments` | `{ ship, record: assignment }` | `Ship` |
| `GET` | `/shipments/{id}/readings` | Readings array for shipment | `Reading[]` |
| `POST` | `/readings/import` | `{ ship, device, rows: Reading[] }` (max 2,000 rows/call) | `Ship` |
| `POST` | `/sensortrust` | `{ ship }` | `Finding[]` |
| `GET` | `/incidents` | List incidents | `Incident[]` |
| `POST` | `/incidents` | Zod `incident` (publishes structured SNS notification) | `Incident` |
| `GET` | `/incidents/{id}/cascade` | Deterministic UTC overlap analysis for all shipments | `CascadeRow[]` |
| `GET` | `/shipments/{id}/custody` | Custody ledger events for shipment | `Chain[]` |
| `POST` | `/custody-events` | `EventData` (validates monotonic UTC timestamp & SHA-256 link) | `Chain` |
| `POST` | `/evidence/presign` | `{ operation: "put", size, mime, checksum }` or `{ operation: "get", id }` | `{ id, url }` |
| `POST` | `/reports` | `{ ship }` (writes forensic JSON report to S3) | `{ url }` |

---

## Testing Instructions

1. **Core engine & CASCADE unit tests:**
   ```bash
   npx tsx --test tests/engines.test.ts
   ```
2. **TypeScript verification & Lambda bundle:**
   ```bash
   npx tsc --noEmit
   npx esbuild aws/index.ts --platform=node --target=node22 --bundle --outfile=aws/dist/index.js
   ```
3. **SAM template lint (requires AWS SAM CLI):**
   ```bash
   cd aws && sam validate --lint
   ```
4. **Live proxy status check:**
   ```bash
   curl http://localhost:3100/api/aws/status
   ```
   - Without `THAWTRACE_GATEWAY_URL`: returns `{"configured":false,"connected":false,"mode":"demo",...}`.
   - With `THAWTRACE_GATEWAY_URL` + valid `Authorization: Bearer <token>`: verifies upstream `/health` and returns `"connected":true,"mode":"aws"` only on HTTP `200`.
5. **In-app UI check:**
   Open **Settings** (`/app/settings`) to inspect the live server-side AWS status badge and optionally test connectivity with an in-memory Bearer token.

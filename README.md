# THAWTRACE

Pharmaceutical cold-chain forensic intelligence platform built with Next.js, React Flow, Recharts, TypeScript, and an optional AWS serverless backend (API Gateway, Lambda, DynamoDB, S3, SNS, CloudWatch).

## Core Capabilities

- **Command Center** — Live shipment integrity metrics, supply chain network overview, and attention feed.
- **Shipments & Digital Thermal Passport** — Create/edit shipments, inspect timelines, and generate local QR thermal passports.
- **Evidence Lab & SENSORTRUST** — Upload CSV/JSON logger exports, map columns, preview validated readings, compute SHA-256 fingerprints, and flag excursions, missing intervals, duplicates, flat runs, out-of-order timestamps, clock discrepancies, and expired calibrations.
- **Incident Intelligence & CASCADE** — Deterministic UTC epoch-millisecond interval-overlap reconstruction (`Direct Overlap`, `Possible Association`, `No Recorded Overlap`, `Unknown`) with an interactive 6-column React Flow graph, synchronised detail panel, and visual UTC alignment timeline.
- **Assets & Custody Ledger** — Manage asset assignments and SHA-256 hash-linked custody event chains with integrity verification.
- **Forensic Reports** — Export downloadable PDF investigation reports, JSON evidence manifests, and CSV datasets.

## Modes

- **DEMO MODE (default):** Synthetic data for *Northstar Biologistics* persisted locally in browser IndexedDB (`idb-keyval`). No AWS credentials required.
- **AWS CONNECTED MODE (opt-in):** Enabled only when server-side `THAWTRACE_GATEWAY_URL` is configured and `/api/aws/status` confirms a live HTTP `200` response from the deployed API Gateway `/health` endpoint.

## Quick Start (Local Demo Mode)

```bash
npm install
npm run dev
```

Open [http://localhost:3000/app](http://localhost:3000/app).

## Tests & Build

```bash
npx tsc --noEmit
npx tsx --test tests/engines.test.ts
npm run build
```

## Deploy to Vercel

THAWTRACE runs in **DEMO MODE** out of the box on Vercel with zero environment variables required.

1. Import `https://github.com/raj-x3/thawtrace` in Vercel (`vercel.json` configures `npm ci` + `npm run build` for Next.js SSR).
2. *(Optional — to enable **AWS CONNECTED MODE**)* Add these **Server-Side Environment Variables** in Vercel Project Settings:
   - `THAWTRACE_GATEWAY_URL` — Deployed API Gateway `Endpoint` (no trailing slash)
   - `THAWTRACE_COGNITO_DOMAIN` — Deployed `CognitoDomain`
   - `THAWTRACE_COGNITO_CLIENT_ID` — Deployed `UserPoolClientId`
   - `THAWTRACE_COGNITO_SCOPE` — `openid email profile thawtrace/workspace`
   - *(Redirect & logout URIs are automatically derived from your Vercel deployment URL.)*
3. Update the AWS SAM stack parameters (`CallbackUrl`, `LogoutUrl`, `CorsOrigin` in `aws/samconfig.toml`) to include your `https://<your-app>.vercel.app` domain and re-run `sam deploy`.

## AWS Deployment

THAWTRACE includes a deployable AWS SAM serverless backend in [`aws/`](./aws/):

- **Template:** `aws/template.yaml` (API Gateway HTTP API v2, Node.js 22 Lambda, DynamoDB single-table with PITR & SSE, private encrypted S3 bucket with TLS-only policy, encrypted SNS topic, CloudWatch JSON logs & 5xx alarm)
- **Lambda Handlers:** `aws/index.ts` (AWS SDK for JavaScript v3)
- **Server-Side Proxy:** `app/api/aws/status/route.ts` and `app/api/aws/[...path]/route.ts`
- **Configuration:** Copy `.env.example` to `.env.local` and set `THAWTRACE_GATEWAY_URL` after deploying.

See [`aws/README.md`](./aws/README.md) for prerequisites, environment variables, deployment commands, least-privilege IAM details, and API contracts.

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

## AWS Deployment

THAWTRACE includes a deployable AWS SAM serverless backend in [`aws/`](./aws/):

- **Template:** `aws/template.yaml` (API Gateway HTTP API v2, Node.js 22 Lambda, DynamoDB single-table with PITR & SSE, private encrypted S3 bucket with TLS-only policy, encrypted SNS topic, CloudWatch JSON logs & 5xx alarm)
- **Lambda Handlers:** `aws/index.ts` (AWS SDK for JavaScript v3)
- **Server-Side Proxy:** `app/api/aws/status/route.ts` and `app/api/aws/[...path]/route.ts`
- **Configuration:** Copy `.env.example` to `.env.local` and set `THAWTRACE_GATEWAY_URL` after deploying.

See [`aws/README.md`](./aws/README.md) for prerequisites, environment variables, deployment commands, least-privilege IAM details, and API contracts.

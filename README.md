# YubiBond Engine

**Deterministic Fixed-Income Pricing and Risk Analytics Platform**

YubiBond Engine is a modular TypeScript monorepo built to compute fixed-income bond pricing, cash-flow schedules, yield-to-maturity, and interest-rate risk metrics with arbitrary-precision decimal arithmetic (`Decimal.js`).

> **Current Stage:** Phase 1 — Project Foundation.  
> Phase 1 establishes the workspace boundaries, strict TypeScript configuration, `Decimal.js` precision context, Express API health and validation foundation, React + Vite + Tailwind analytical shell, and automated test/lint pipelines. Advanced bond mathematics and solvers are scheduled for Phases 2 and 3.

---

## Repository Structure

```text
yubi-bond-engine/
  apps/
    api/              # Express + TypeScript REST server & Zod env validation
    web/              # React + Vite + Tailwind CSS + Lucide analytics workstation
  packages/
    finance-core/     # Isolated 28-digit Decimal.js precision engine & domain guards
    shared/           # Canonical fixed-income types, AppError contracts, Zod helpers
  tests/              # Cross-package integration tests
  benchmarks/         # Performance & numerical accuracy benchmark harnesses
  docs/               # Architecture & mathematical specification docs
  eslint.config.js    # Flat ESLint v9 configuration
  tsconfig.base.json  # Strict TypeScript compiler baseline
  vitest.config.ts    # Unified Vitest runner across workspaces
```

---

## Prerequisites

- **Node.js** `>= 20.11.0` (see `.nvmrc`, recommended `22.14.0` LTS)
- **npm** `>= 10.0.0`

---

## Quick Start

1. **Install dependencies**

```bash
npm install
```

2. **Configure environment (optional for local defaults)**

Copy `.env.example` in `apps/api/` and `apps/web/` if you need custom ports or CORS origins:

- `apps/api/.env.example`: `NODE_ENV`, `HOST`, `PORT` (default `4000`), `CORS_ORIGIN` (default `http://localhost:5173`), `LOG_LEVEL`
- `apps/web/.env.example`: `VITE_API_BASE_URL`, `VITE_API_PROXY_TARGET` (default `http://127.0.0.1:4000`)

3. **Run development servers (API + Web concurrently)**

```bash
npm run dev
```

- Web UI: `http://localhost:5173`
- API Health Endpoint: `http://127.0.0.1:4000/api/health`

---

## Available Scripts

| Command                | Description                                                                       |
| ---------------------- | --------------------------------------------------------------------------------- |
| `npm install`          | Install all workspace dependencies                                                |
| `npm run dev`          | Start `@yubi/api` (`tsx watch`) and `@yubi/web` (`vite`) concurrently             |
| `npm test`             | Run Vitest unit, property-based (`fast-check`), and API (`supertest`) tests       |
| `npm run lint`         | Run ESLint across all TypeScript and React files                                  |
| `npm run format:check` | Verify Prettier formatting across the repository                                  |
| `npm run typecheck`    | Run strict `tsc --noEmit` across all workspaces                                   |
| `npm run build`        | Build `@yubi/shared`, `@yubi/finance-core`, `@yubi/api`, and `@yubi/web` in order |

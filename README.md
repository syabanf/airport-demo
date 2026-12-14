# BEA-AIMS interactive demo

Frontend prototype for Bali Exclusive Airport covering M1 (AOCC & digital twin), M3 (passenger & FBO), M5 (ground operations), M6 (asset & energy), M7 (mobility) and M8 (commercial & finance). It follows the SRS draft 0.1 (MBIP, 30 November 2026), the business system research and the Interactive Demo Master Blueprint. All names, ids, prices, telemetry and feeds are fictional.

## Run

```bash
pnpm install
pnpm dev
```

Open `http://localhost:5173/overview`. Other commands: `pnpm check` (typecheck, lint, tests), `pnpm build`, `pnpm preview`.

## Using the demo

- **Demo Studio** (`/demo`) runs the eight-step private jet story: quote and confirm five services, plan staff and GPUs, a +30 minute ETA change, a GPU condition warning and maintenance hold, backup assignment, service delivery, and maker-checker billing to a paid Rp14,250,000 invoice. Each button runs the same guarded commands a user would.
- **Role switch** (header pill) changes who acts. It never edits records or the audit log. Guests and ground staff work in their phone apps: `/guest` and `/staff`.
- **Demo clock** starts at 09:00 WITA on 15 July 2027 and only moves forward through Demo Studio. Tasks cannot start before their window.
- **Reset**: Demo Studio → Reset demo returns the exact 09:00 baseline (seed `bea-demo-v1`). "Pitch start" loads the state after step 3 for the five-minute version.
- **Persistence**: the state lives in this browser's localStorage. A second tab picks up changes; there is no cross-device sync.

## Structure

One Vite + React 19 + Tailwind 4 app in clean architecture (`src/architecture.test.ts` enforces the import direction):

- `src/domain`: the state model, seed world, guarded commands (`commands.ts`), KPIs, the guided scenario, concierge intents, what-if simulation and synthetic series. No React.
- `src/application/store.ts`: runs commands as the current role, persists the snapshot, resets.
- `src/infrastructure/localSnapshot.ts`: localStorage adapter.
- `src/presentation`: WIT v2 UI kit, charts, three.js twin, shell, and one folder per module under `features/`.

`src/domain/demo.test.ts` covers the blueprint acceptance tests DEMO-01 to DEMO-23 and runs the full guided script.

## Limits

Simulated: AODB, AVSEC, weather, CIQ, ERP, payment, traffic, ferry, telemetry, ANPR and the AI concierge (deterministic intents, no LLM). No real biometrics, payments, equipment control or personal data. SRS availability, latency and recovery targets are production design targets, not shown by this prototype. FR coverage and fidelity per requirement: `/coverage`.

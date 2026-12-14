# BEA-AIMS interactive demo

Frontend prototype for Bali Exclusive Airport covering M1 (AOCC & digital twin), M2 (flight ops & airside), M3 (passenger & FBO), M4 (security & safety), M5 (ground operations), M6 (asset & energy), M7 (mobility) and M8 (commercial & finance). All names, ids, prices, telemetry and feeds are fictional.

## Run

```bash
pnpm install
pnpm dev
```

Open `http://localhost:5173`. Other commands: `pnpm check` (typecheck, lint, tests), `pnpm build`, `pnpm preview`.

## Using the demo

- **Console** (the default): `/` opens the overview with every module in the sidebar.
- **Guided flow**: the red button in the header opens one panel with one red button. It walks 49 points in module order, M1 to M8. Each stop explains itself in plain words, opens its page and rings the part to look at; "Show me" brings you back there. The points live in `src/domain/scenario.ts`.
- A stop is always a replay from 09:00 through the same guarded commands a user would run, so Next, Back and a jump to any module land on the same records. Changes made by hand are replaced.
- **All screens** closes the panel and returns to the console.
- **Site location** (`/location`) shows the site in Pengambengan, Jembrana, from the island down to the village. Coast, roads and boundary come from OpenStreetMap (© OpenStreetMap contributors, ODbL). The runway and terminal on top are an example.
- **Full screen**: the corner button on the digital twin and on the map. Escape leaves it.
- **Data & summary** (`/data`) totals ten lists: flights, guests, staff, assets, work orders, vehicles, trips, parking bookings, customers and tenants. Each list (`/data/<type>`) has summary tiles, search, filters, sorting, pages, and add, edit and delete. One role owns each list; other roles get a button that switches. A record that others point to cannot be deleted, and work order, trip and parking statuses only move through their workflow pages.
- **Demo Studio** (`/demo`) holds the presenter tools: clock, feed changes, failures, reset, and a jump to any point.
- **Role switch** (header pill) changes who acts. It never edits records or the audit log. Guests and ground staff work in their phone apps: `/guest` and `/staff`.
- **Demo clock** starts at 09:00 WITA on 15 July 2027 and only moves forward through Demo Studio. Tasks cannot start before their window.
- **Reset**: Demo Studio → Reset demo returns the exact 09:00 baseline (seed `bea-demo-v2`).
- **Persistence**: the state lives in this browser's localStorage. A second tab picks up changes; there is no cross-device sync.

## Structure

One Vite + React 19 + Tailwind 4 app in clean architecture (`src/architecture.test.ts` enforces the import direction):

- `src/domain`: the state model, seed world (`seed.ts` for the story, `seedRecords.ts` for the rest of the day), guarded commands (`commands.ts`), the editable lists (`records.ts`), KPIs, the guided flow (`scenario.ts`), the site, concierge intents, what-if simulation and synthetic series. No React.
- `src/application/store.ts`: runs commands as the current role, persists the snapshot, resets.
- `src/infrastructure/localSnapshot.ts`: localStorage adapter.
- `src/presentation`: WIT v2 UI kit, charts, three.js twin, shell, and one folder per module under `features/`.

`src/domain/demo.test.ts` covers the blueprint acceptance tests DEMO-01 to DEMO-23 and walks every stop of the guided flow. `src/domain/records.test.ts` adds, changes and deletes a record of every type.

## Limits

Simulated: AODB, AVSEC, weather, CIQ, ERP, payment, traffic, ferry, telemetry, ANPR and the AI concierge (deterministic intents, no LLM). No real biometrics, payments, equipment control or personal data. SRS availability, latency and recovery targets are production design targets, not shown by this prototype. FR coverage and fidelity per requirement: `/coverage`.

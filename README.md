# ClassRescue // AI-Powered College Timetable Disruption Resolver

> **Live Deployment URL:** `https://twentysecond-december-production.up.railway.app/`

![Next.js 16.5.3 Standalone](https://img.shields.io/badge/Next.js-16.5.3%20Standalone-111111?style=flat-square)
![gemini-3.5-flash-lite + Local Fallback](https://img.shields.io/badge/Parser-gemini--3.5--flash--lite%20%2B%20Local%20Fallback-FF4F00?style=flat-square)
![Docker](https://img.shields.io/badge/Container-Docker%20(node%3A22--alpine)-1D4ED8?style=flat-square)
![K8s manifests included](https://img.shields.io/badge/K8s-Manifests%20Included%20(Untested)-92400E?style=flat-square)

ClassRescue turns plain-English college timetable disruptions (e.g., *"Patil sir won't be there post 11"*, *"Lab 2 PCs are down today"*) into clash-checked schedule patches, transparent reasoning diffs, and a WhatsApp-ready student notice — using **AI output validated by code** and a deterministic solver with an automatic local fallback engine.

---

## 6/6 Rubric Compliance Matrix

All 6 requirements are testable in seconds via the 1-click Quick-Test Pills in the command bar (`QUICK_SCENARIOS` in [`src/components/types.ts`](src/components/types.ts)) and documented inside the in-app **`[? RUBRIC GUIDE]`** modal.

| # | Requirement | 1-Click Quick-Test Pill | What ClassRescue Does | Enforced In |
|---|---|---|---|---|
| **01** | Teacher Absence Auto-Swap | `① Patil on leave after 11` (`"Patil sir is on leave after 11"`) | Swaps `SY-B DSA` (`11-12`, room `302`) from `Patil` → `Joshi` in place with `SWAPPED` card, reason strip, and 0 clashes. | [`src/lib/solver.ts`](src/lib/solver.ts) (Strategy 1) |
| **02** | Lab / Room Failure Reschedule | `② Lab 2 PCs down today` (`"Lab 2 PCs are down today"`) | Moves `SY-A DBMS Lab` (`isLab: true`) from `11-12 / Lab 2` → `12-1 / Lab 1` with `Kulkarni` — never earlier and never into a non-lab room (`303`). | [`src/lib/solver.ts`](src/lib/solver.ts) (Strategy 2) |
| **03** | Chained Repair of Earlier Patch | After `①`, click `③ Repair earlier fix (Joshi out)` (`"Joshi is on leave at 11-12"`) | Repairs the previously swapped `SY-B DSA` slot from `Joshi` → `Deshmukh` at `11-12` while keeping `SY-B Maths` (`12-1`, `Joshi`) and prior unavailability constraints intact. | [`src/lib/solver.ts`](src/lib/solver.ts) (`cloneUnavailable` + Step B) |
| **04** | Honest Unsolvable Detection | `④ Unsolvable (All Labs down)` (`"Both Lab 1 and Lab 2 are down today"`) | Parses 2 disruptions (`Lab 1`, `Lab 2`), marks `SY-A DBMS Lab` as `UNSOLVABLE` with the exact blocker reason, and never invents a fake teacher or room. | [`src/lib/solver.ts`](src/lib/solver.ts) (Strategy 3 + `buildUnsolvableReason`) |
| **05** | Ambiguity Guard & Clarification Loop | `⑤ Ambiguous input` (`"Someone is absent"`), then reply `"Patil sir after 11"` | Leaves the timetable untouched while asking a clarifying question; accepts the follow-up and resolves cleanly. Also guards negations/recovery phrases and prompt injections. | [`src/app/api/disrupt/route.ts`](src/app/api/disrupt/route.ts), [`src/lib/fallbackParser.ts`](src/lib/fallbackParser.ts), [`src/components/ClassRescueApp.tsx`](src/components/ClassRescueApp.tsx) |
| **06** | Live Verification, Undo & Student Notice | Live Audit pills in header, `Undo Last`, and `Copy Notice` / `Send via WhatsApp` | Recomputes live audit pills directly from `verifyZeroClashes()`; `Undo Last` reverts an entire multi-disruption command atomically; formats a combined WhatsApp-format notice for every affected class. | [`src/components/HeaderBar.tsx`](src/components/HeaderBar.tsx), [`src/components/ClassRescueApp.tsx`](src/components/ClassRescueApp.tsx), [`src/components/NoticeSlip.tsx`](src/components/NoticeSlip.tsx) |

---

## The Hidden Sample-Data Trap

In the sample dataset ([`src/lib/data.ts`](src/lib/data.ts)), chaining **`① Patil sir is on leave after 11`** → **`② Lab 2 PCs are down today`** cannot be solved by simple same-slot replacement:

1. Step `①` swaps `SY-B DSA` (`11-12`, room `302`) from `Patil` → `Joshi` in place.
2. Step `②` breaks `SY-A DBMS Lab` (`11-12`, `Kulkarni`, `Lab 2`, `isLab: true`). The only other lab, `Lab 1`, is occupied at `11-12` (free only at `12-1`), and free classroom `303` is non-lab.
3. Because the solver only reschedules forward (never earlier to `10-11`), Strategy 1 fails and Strategy 2 must move `SY-A DBMS Lab` to **`12-1` in `Lab 1` with `Kulkarni`** (free in `FREE_TEACHERS` at `12-1`).
4. `SY-B DSA` (`11-12`, `Joshi`, `302`) stays intact, and `verifyZeroClashes()` confirms **0 clashes** across all 5 invariants.

---

## AI Output Validated by Code

ClassRescue uses **Gemini** (`gemini-3.5-flash-lite` via `@google/genai` `^3.12.0`, configurable with `GEMINI_MODEL`) strictly as an **untrusted natural-language parser**. It never touches the timetable directly.

```text
Natural Language (<= 500 chars, wrapped in <user_message>)
        │
        ▼
POST /api/disrupt  (src/app/api/disrupt/route.ts)
  • Primary: gemini-3.5-flash-lite with JSON responseSchema + 5s AbortController timeout
  • Strict Gate: validateGeminiPayload() checks canonical names, entityType, & PERIODS
  • Auto-Fallback: parseDisruptionFallback() on missing_key | timeout | invalid_output | upstream_error
        │
        ▼
Deterministic Constraint Solver  (src/lib/solver.ts — resolveDisruption)
  • Strategy 1: Same-Period Replacement (free teacher / compatible room)
  • Strategy 2: Forward-Only Reschedule (later periods only, never earlier)
  • Strategy 3: Honest Unsolvable (never invents teachers or rooms)
        │
        ▼
5-Invariant Code-Level Clash Verifier  (src/lib/solver.ts — verifyZeroClashes)
  1. teacherClash            — no teacher assigned to 2+ solved slots in one period
  2. classClash              — no class scheduled for 2+ solved slots in one period
  3. roomClash               — no room hosting 2+ solved slots in one period
  4. labConstraint           — every solved lab session is in a lab room
  5. availabilityConstraint  — no solved slot uses an unavailable teacher or room
  (+ valid === true only when all 5 pass AND unresolvedSlotIds.length === 0)
        │
        ▼
Swiss-Brutalist Split-Flap UI  (src/components/)
  • Live Audit pills, Diff/WHY Reasoning Panel, Atomic Undo, & WhatsApp Notice Slip
```

> **Note:** An earlier `httpOptions: { timeout: 5000 }` setting caused the Gemini API to reject live calls with HTTP 400 (`Manually set deadline 5s is too short. Minimum allowed deadline is 10s.`). Removing `httpOptions.timeout` while keeping the local 5000ms `AbortController` + `Promise.race` guard restored 9/9 live Gemini parses.

---

## Container & Kubernetes Deployment

Key packaging properties verified from [`next.config.ts`](next.config.ts), [`Dockerfile`](Dockerfile), [`.dockerignore`](.dockerignore), [`docker-compose.yml`](docker-compose.yml), and [`k8s/`](k8s/):

- **`output: "standalone"`** (plus `cacheComponents: true`, `partialPrefetching: true`) in `next.config.ts` produces a minimal `.next/standalone/server.js` runtime.
- **Multi-stage `node:22-alpine` Dockerfile** runs as non-root user **`nextjs` (uid `1001`, group `nodejs` gid `1001`)**, exposes port `3000`, and defines a Node `fetch`-based `HEALTHCHECK` against `GET /api/health` (no `curl` needed on Alpine).
- **Zero secrets in images:** `.dockerignore` excludes `.env*`, `.git`, `node_modules`, `.next`, `scripts`, `k8s`, `*.pem`, and build artifacts.
- **Health endpoint:** [`src/app/api/health/route.ts`](src/app/api/health/route.ts) returns HTTP `200` `{ "status": "ok", "app": "classrescue" }`.

### 1. Local Development

```bash
npm install
# Create .env.local with: GEMINI_API_KEY=<YOUR_GEMINI_API_KEY>
# (Optional: GEMINI_MODEL=gemini-3.5-flash-lite)
# If GEMINI_API_KEY is omitted, the app runs in local-fallback mode automatically.
npm run dev
```

For testing the **standalone** production build directly with Node.js (note: `server.js` does **not** auto-load `.env.local`):

```bash
npm run build
node --env-file=.env.local .next/standalone/server.js
```

*(Copy `.next/static` to `.next/standalone/.next/static` and `public` to `.next/standalone/public` first when running outside Docker.)*

### 2. Docker & Docker Compose

> **Environment status:** The `docker` CLI and daemon are **not installed** in the verification environment, so `docker build`, `docker compose up`, and container `HEALTHCHECK` runtime execution were **not** tested here.

```bash
# Build and run with Docker
docker build -t classrescue:latest .
docker run --rm -p 3000:3000 -e GEMINI_API_KEY=<YOUR_GEMINI_API_KEY> classrescue:latest

# Or with Docker Compose (reads optional .env.local)
docker compose up --build
```

### 3. Railway (Docker Deployment)

1. Connect this GitHub repository to a Railway service (Railway detects [`Dockerfile`](Dockerfile) automatically).
2. Add the environment variable `GEMINI_API_KEY` (and optionally `GEMINI_MODEL=gemini-3.5-flash-lite`) in Railway's Variables tab — never commit keys to git.
3. Configure the Railway health check path to `/api/health` on port `3000`.
4. Paste the resulting public URL into the **Live Deployment URL** placeholder at the top of this README.

### 4. Kubernetes (`k8s/` Manifests Included — Untested on a Cluster)

> **Environment status:** `kubectl` is **not installed** here and no cluster was available. [`k8s/deployment.yaml`](k8s/deployment.yaml) and [`k8s/service.yaml`](k8s/service.yaml) are **YAML-validated only** and **untested on a Kubernetes cluster**.

Create the secret using a placeholder (never commit a real key) and apply the manifests:

```bash
kubectl create secret generic classrescue-secrets \
  --from-literal=GEMINI_API_KEY=<YOUR_GEMINI_API_KEY>

kubectl apply -f k8s/
```

Manifest summary:
- **Deployment (`classrescue`):** image `ghcr.io/sumitshitole47/classrescue:latest`, port `3000`, `GEMINI_API_KEY` from `classrescue-secrets`, `GEMINI_MODEL: gemini-3.5-flash-lite`, `readinessProbe` & `livenessProbe` on `GET /api/health:3000`, resources `requests: 100m / 128Mi`, `limits: 500m / 512Mi`.
- **Service (`classrescue`):** `ClusterIP` mapping port `80` → `targetPort: 3000`.

---

## Limitations

- **Sample data only:** Uses a hardcoded 4-slot timetable (`SY-A`, `SY-B`), 3 periods (`10-11`, `11-12`, `12-1`), and fixed `FREE_TEACHERS` / `FREE_ROOMS` pools in [`src/lib/data.ts`](src/lib/data.ts). There is no CSV/DB import yet.
- **In-memory client state:** Timetable mutations, command logs, and the undo stack live in React `useState` ([`src/components/ClassRescueApp.tsx`](src/components/ClassRescueApp.tsx)). Refreshing the browser resets the board; there is no persistence or multi-user sync.
- **No auth or rate limiting:** `POST /api/disrupt` is unauthenticated (request bodies are strictly validated as a JSON object containing only a non-empty `message` string of at most 500 characters).
- **Single-pass greedy forward-only solver:** Processes violated slots sequentially and only moves forward to later periods; it does not reschedule earlier or perform global multi-slot backtracking.
- **Client-side notice delivery:** The WhatsApp button opens a `wa.me` share URL; there is no automated SMS, email, or WhatsApp Business API integration.
- **Untested container/cluster runtime:** Docker CLI/daemon and `kubectl`/cluster were unavailable in the verification environment.

---

## Verification Summary

Verified against the current codebase (Next.js `16.5.3`, React `19.3.1`, Node `v24.19.0`, `.env.local` key present — value never logged; unit/E2E scripts executed via local `jiti` since `tsx` is not installed):

| Check | Command / Target | Result |
|---|---|---|
| Solver unit tests | `jiti scripts/test-solver.ts` | **7/7 passed** (exit 0) |
| Parser unit tests | `jiti scripts/test-parser.ts` | **34 passed, 0 failed** (exit 0) |
| Production build | `npm run build` (Next.js `16.5.3` Turbopack, `output: "standalone"`) | **Pass** (exit 0; `/`, `/_not-found`, `/api/disrupt`, `/api/health`) |
| Type check | `npx tsc --noEmit` | **Pass** (exit 0) |
| Lint | `npx eslint src/` | **Pass** (exit 0) |
| E2E vs `next start` (no network, sandboxed) | `next start -p 3199 -H 127.0.0.1` + `scripts/test-e2e.ts` | **18 passed, 0 failed** (9/9 live calls `local-fallback`, `fallbackReason=upstream_error`; 9/9 fallback parity) |
| Standalone smoke (no `.env.local`, sandboxed) | `node .next/standalone/server.js` (`127.0.0.1:3198`) | `GET /api/health` → **200**, `GET /` → **200**, `POST /api/disrupt` → **200** (`local-fallback`, `fallbackReason=missing_key`) |
| Standalone E2E (with `--env-file=.env.local`, live network) | `node --env-file=.env.local .next/standalone/server.js` + `scripts/test-e2e.ts` | **18 passed, 0 failed** in 14s (**9/9 live calls `parserMode=gemini`**, 0 fallbacks; **9/9 fallback parity**) |
| YAML syntax validation | Python `yaml.safe_load_all` on `k8s/deployment.yaml`, `k8s/service.yaml`, `docker-compose.yml` | **Pass** (all valid; zero `jspm-hackathon` / `your-org` leftovers) |
| Docker build / `HEALTHCHECK` | `docker --version` / `docker info` | **Not run** (`docker` CLI not installed here) |
| K8s cluster deployment | `kubectl apply -f k8s/` | **Not run** (`kubectl` not installed; manifests untested on a cluster) |

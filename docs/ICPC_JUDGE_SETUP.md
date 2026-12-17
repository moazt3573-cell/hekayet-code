# ICPC Academy Server-Side Remote Judge Setup

## Security Architecture
- **Hidden test cases** live strictly on the server inside `server/icpcHiddenTests.ts` and are **never** bundled into `src/` client files.
- Official contest submissions and C++/Java evaluations call `POST /api/icpc/judge`, which evaluates code against `SERVER_ICPC_HIDDEN_TESTS` through a server-configured Judge0 endpoint.
- If Judge0 is not configured (`JUDGE0_API_URL` is unset), the UI cleanly reports **"قريباً" / "Coming soon"** for C++/Java and official timed server judging while all story lessons, quizzes, reading, TRD builder, virtual replays, and Python sample practice continue to work offline/in-browser via Pyodide.

## Option A: Express + Judge0 (Recommended for Self-Hosted / Cloud Run)
Set the following server-only environment variables (never prefix with `VITE_`):
- `JUDGE0_API_URL` — e.g. `https://judge0-ce.p.rapidapi.com` or your private Judge0 instance URL
- `JUDGE0_API_KEY` — Judge0 auth/RapidAPI key (optional if your private instance requires none)

Judge0 Language IDs used by `POST /api/icpc/judge`:
- C++ (GCC): `54`
- Java (OpenJDK): `62`
- Python 3: `71`

## Option B: Firebase Cloud Functions (Requires Firebase Blaze Plan)
To execute hidden tests entirely inside Firebase Cloud Functions:
1. Upgrade your Firebase project from the Spark (free) tier to the **Blaze (pay-as-you-go)** plan.
2. Deploy an HTTPS callable or Express-backed Gen-2 Cloud Function `submitIcpcSolution` with `JUDGE0_API_URL` and `JUDGE0_API_KEY` stored in **Cloud Secret Manager**.
3. Verify `context.auth` in the Cloud Function, run `SERVER_ICPC_HIDDEN_TESTS[problemId]`, and write verified `icpcSubmissions` & `icpcSolvedMarkers` from the function.

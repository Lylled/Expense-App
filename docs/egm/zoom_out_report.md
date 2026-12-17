# Stage 5: Initial Zoom Out Review

Target: `docs/designs/ai-feature-measurement.md` (full file)
Context: `docs/egm/concepts_brief.md`, `CLAUDE.md`, `supabase/functions/parse-receipt/index.ts`, `supabase/functions/chat-assistant/index.ts`
Reviewers: egm-zoom-out (standard: zoom-out-standard), egm-inventive-catalyst (Mode: REVIEW). Both ran; no failed reviewers.

---

## Part A: Zoom Out (egm-zoom-out)

Verdict: PASS WITH CHANGES. No Blockers, 5 Majors, 5 Nits.

The design states its purpose (demo-day evidence, then real fixes) and addresses the root problems (summed Kari usage, outcomes invisible in logs, Gemini 503s). It follows project conventions (self-contained edge functions, caller JWT, no new table, script modelled on `scripts/seed-test-data.mjs`). Scope cuts are sound.

### ZO-M1 (Major): Fallback model is a second, speculative feature inside the "first fix", and the 20 s budget often cuts it off
- Where: Decisions (Gemini retry); Part 1 parse-receipt changes; Open Questions (fallback model); Alternative G; Rollout step 3; Implementation Plan section 1.
- Problem: `GEMINI_FALLBACK_MODEL` adds a secret, an open question and a candidate-benchmarking step that costs quota days. It mixes two models into "after" accuracy. With 503s observed at 3.5-5.5 s, two failed attempts plus ~1 s and ~2 s waits (+30 % jitter) use ~10-15 s, leaving ~5-10 s for the fallback attempt, which is then often cut short or skipped.
- Required change: ship the retry with the same model first; move the fallback to Future Improvements unless after-fix runs show retries also failing. If kept, split accuracy by answering model and show the time budget for two 5.5 s overload responses.

### ZO-M2 (Major): Kari model time vs tool time cannot be measured as written
- Where: Implementation Plan section 2 (`for await` bullet, "time the loop resumes", `toolMs`); Goal 1; Part 1 `modelMs`.
- Problem: from the iterator consumer, tool execution and the next API call both happen inside the runner's next step, so `modelMs` would include Supabase queries. `toolMs` is missing from the v1 diagnostics shape.
- Required change: wrap each `betaZodTool` `run` (chat-assistant/index.ts:249-403) with a timer that adds to a per-request `toolMs`; add `toolMs` to the shape; define `modelMs` accordingly; drop the "loop resumes" approach.

### ZO-M3 (Major): Receipt warm-up uses a scan, so the last receipt is never measured
- Where: CUJ 1; Part 2 "Order and pacing"; Implementation Plan section 4; Goal 5.
- Problem: counter increments before Gemini and rejects only when `scansToday > 50` (parse-receipt:225-237). Warm-up + ~50 receipts → request 51 gets 429 every day; manual checks make it worse.
- Required change: hard fixture limit (receipts + warm-up + spare ≤ 50, e.g. 48), or a quota-free reachability check.

### ZO-M4 (Major): Calls without diagnostics have no outcome, so the error rate can drop the worst failures
- Where: Goal 3; Part 1 outcome list; NFR `diagnostics: null`; Implementation Plan section 5 `summarize`.
- Problem: client network failures, gateway/platform errors (time limit kill, 5xx/546, 526), non-JSON bodies and `diagnostics: null` have no server outcome and would vanish from the error rate.
- Required change: client-assigned outcomes (e.g. `no_diagnostics` / `gateway_error` / `client_network_error`) recorded by `run.mjs`, counted in the error rate, with a `lib.test.js` case.

### ZO-M5 (Major): Day-to-day before/after comparison is weaker than the per-attempt data already collected
- Where: Goal 8; CUJ 3; Rollout steps 2-4; Decisions (daily limits).
- Problem: Gemini overload varies by time and day; comparing a few before days with a few after days mostly measures Gemini's load. `calls` already shows, per request, whether the first attempt failed.
- Required change: make the within-run counterfactual (first-attempt vs final failure rate on the same calls) the primary evidence; shorten the baseline to 1-2 days or justify it.

### ZO-N1 (Nit): Re-encoding with sharp on every run works against frozen inputs
- Required change: re-encode once when freezing fixtures, send stored bytes, record encoder version in FIXTURE_VERSION; drops the second package.json.

### ZO-N2 (Nit): 20 s limit also applies to the baseline, so it is not "today's behaviour"
- Required change: keep 60 s when attempts = 1, or drop the claim and state the difference.

### ZO-N3 (Nit): Diagnostics fields no report uses (`coldStart`, `requestBytes`, `httpStatus`)
- Required change: add cold/warm split and request size to the report, or drop the fields from v1.

### ZO-N4 (Nit): Factual and consistency details in the Implementation Plan
- "All 14 existing call sites": parse-receipt has 12 `jsonResponse` calls (lines 193, 200, 208, 215, 220, 230, 233, 279, 286, 297, 302, 304).
- `summarize` wording on `fallback_reply` is ambiguous; state it is not a success.
- CLAUDE.md "unit tests for `src/lib/*` only" must also be updated in section 12.

### ZO-N5 (Nit): Altitude
- Technical Plan repeats implementation detail (jitter, `usageMetadata` fields, company-form suffixes). Keep policy only, and add one sentence on Gemini 429 from an exhausted project quota versus temporary overload and whether it is retried.

Reuse checks: `loadEnvLocal`/`decodeEnvFile` copied from the seed script (acceptable); Finnish amount rules duplicated from `src/lib/number-format.ts` (acceptable, pin tests to `formatNumber` output incl. no-break space); no existing percentile/statistics code to reuse.

---

## Part B: Inventive Catalyst (egm-inventive-catalyst, Mode: REVIEW)

Verdict: false compromises detected. 2 Major, 3 Nit.

### IC-1 (Major): Before/after depends on separate days, but each response already carries its own comparison
- Where: Goal 8; CUJ 3; Rollout steps 2-4; Decisions (daily limits); Alternative F.
- False compromise: the fix is tested on different days than the baseline, under different Gemini load; a quiet week would look like a successful fix.
- Resolution: paired comparison inside each after-fix run. "Without retry" = outcome of `calls[0]`, latency `calls[0].ms + (totalMs - modelMs)`; "with retry" = final outcome and `totalMs`. Keep a short `GEMINI_MAX_ATTEMPTS=1` baseline only as a sanity check.
- Liabilities: attempt 1's timeout is the remaining 20 s deadline, not 60 s (see IC-4); needs one sentence of explanation in the report; one more computed view with a unit test.

### IC-2 (Major): Receipt warm-up uses a scan, pushing warm-up + 50 receipts over the daily limit
- Where: CUJ 1; Part 2; Implementation section 4; README checklist.
- Resolution: use a deliberately invalid request as warm-up (no `imageBase64`; `{ messages: [] }` for chat). Validation runs before the counter in both functions (parse-receipt 192-237; chat-assistant 186-223), so it passes the gateway, exercises auth, starts the instance, returns `validation` and uses no quota or tokens. Record `warmup: true`; any other outcome stops the run.
- Liabilities: does not warm the TLS connection to Gemini/Anthropic; depends on validation order (comment it in both functions or check `diagnostics.outcome`).

### IC-3 (Nit, borderline Major): Claude internal retries accepted as invisible
- Where: Open Questions (Claude retry visibility); Part 1; Implementation section 2.
- Resolution: pass a counting `fetch` wrapper to `new Anthropic({ apiKey, maxRetries: 2, fetch })` recording per-HTTP-attempt `{ ms, status }` without reading the body.
- Liabilities: verify the `fetch` option in SDK 1.16.0; never read or clone the body; document sequential-call assumption; extra fields must land before first deploy to keep `v: 1`.

### IC-4 (Nit): "Baseline = today's behaviour" contradicts the 20 s deadline
- Resolution: make the deadline a secret `GEMINI_REQUEST_DEADLINE_MS` (default 20000) and run the baseline at 60000, or drop "today's".
- Liabilities: one more secret to remember to delete; README checklist must cover it.

### IC-5 (Nit): Mixed models and repeated reads pooled into one accuracy figure
- Where: Goal 5; Alternative G; `summarize` / `wilsonInterval`.
- Resolution: group accuracy by answering model; compute the Wilson interval over distinct receipts; report cross-day agreement as a separate stability figure; flag mixed `modelVersion` values.
- Liabilities: more tables; small n for the fallback model.

Checked and not flagged: quota on failed scans (Alternative H), no separate Anthropic key (Alternative I), diagnostics visible to all users, results files instead of a table.

# Stage 6: Comprehension Test

Target: `docs/designs/ai-feature-measurement.md`. FeatureRange 1..293, DetailedRange 294..409.
Reviewer: egm-comprehension, dispatched directly, no document standard, no context files.

## Paraphrase of FeatureRange

**What this proposes.** The proposal adds measurement to the app's two AI features. Receipt reading is the `parse-receipt` edge function, which sends a photo to Gemini. Kari is the `chat-assistant` edge function, which runs Claude in a tool loop of up to 8 model calls. Both functions would attach a content-free `diagnostics` object to every JSON response and also log it as one line. The object holds outcome, timings, cold start flag, model version and per-call token usage. For Kari, tokens are summed across the whole tool loop, not taken from the last reply only. A local Node script, `benchmark/run.mjs`, signs in as one test user and calls the deployed functions one at a time. It sends about 50 frozen receipt photos (re-encoded the way the app encodes them) and a fixed question set. It checks receipt fields against hand-written answers and checks Kari's answers against numbers computed from the test account's data. Each run writes a committed folder (`run.json` plus `calls.jsonl`). A `report` command compares before and after runs: n, median, max, p95 only when n >= 100, p99 only when n >= 500, outcome counts, cost from a dated price table, and Wilson confidence intervals. The first fix is also in scope: Gemini retries on 429/500/503 or connection errors, at most 3 attempts within 20 s, with an optional fallback model on the last attempt. It is controlled by `GEMINI_MAX_ATTEMPTS`. A baseline is run with the setting at 1, then the after-fix run, spread over several days so the existing daily quotas (50 scans, 60 messages) are respected. There is no database table, no metrics from real users and no AI judge.

**How the existing system works, per this document.** Only Supabase's request log records duration and status. It is kept briefly and can be queried 24 hours at a time. `parse-receipt` calls Gemini once with a 60 s timeout and no retry. It increases the daily scan counter before the call, so a failed scan still uses quota. On 2026-12-16, 3 of 7 scans failed with Gemini 503. `chat-assistant` awaits the SDK tool runner, which returns only the last reply, so token usage is undercounted. Some failures come back as HTTP 200 with a fallback sentence. Functions are deployed by pasting code into the Supabase dashboard, and the app would ignore any new response field.

## Paraphrase of DetailedRange

Both functions get a module-level `warm` flag and local `newDiagnostics` / `finishDiagnostics` helpers. `jsonResponse` gains a `diagnostics` argument. Each existing call site is mapped to an outcome word.

- **`parse-receipt`:** gains the retry loop with waits of 1 s and 2 s plus up to 30% jitter. It stops when the remaining time is shorter than the next wait, and records per-attempt model, ms, status and `usageMetadata` tokens.
- **`chat-assistant`:**
  - Sets `maxRetries: 2` explicitly.
  - Iterates the runner with `for await` and records per-reply model, ms, stop_reason and full usage, plus a `toolMs`.
  - Tags empty replies as `fallback_reply`.
- **Benchmark package and script:** a separate `benchmark/package.json` (CommonJS, `sharp` only) and `run.mjs` with `receipts`/`chat`/`report` commands and the options `--limit`, `--notes`, `--before`, `--after`. The script makes a warm-up/reachability call and stops on HTTP 429 or on a paused project. It writes run folders and prints a summary.
- **Logic and tests:** pure helpers in `lib.js` (nearest-rank percentile, Wilson interval, store-name normalisation, receipt matching, expected sums, Finnish-format amount detection, cost, summarize) with Jest tests in `lib.test.js`.
- **Data files:** a `prices.json` and committed `fixtures.example/` formats. The default question set is 20 questions, 5 per type.
- **Other files:** a README with setup, the checklist and a glossary, plus `.gitignore`, `CLAUDE.md` and `PROGRESS.md` updates.
- **Verification:** typecheck, test, lint, manual checks in browser devtools and the Supabase log, and a small pilot run.

## Findings

Every section could be paraphrased, so there is no Blocker. Findings 1, 2 and 5 are internal inconsistencies that would affect real runs.

1. **Major. Lines 72-74, 155, 333, 367 (receipt quota arithmetic).** The receipt warm-up goes to `parse-receipt` and uses one scan; 50 + 1 exceeds the 50-scan limit, so the last receipt of every daily pass becomes `quota`. The chat section leaves room for the warm-up (line 367), the receipt section does not. **Required change:** state the receipt count per pass so that receipts + warm-up <= 50, split over days, or say how the warm-up avoids quota.
2. **Major. Lines 186 vs 367 vs 403 (pilot size).** Cost control says "about 10 questions per type" (40); the default set is 5 per type (20); the E2E pilot is `chat --limit 8`. How `--limit` selects across types is undefined. **Required change:** one pilot size, and define `--limit n` (first n or n per type).
3. **Major. Lines 30, 124-128, 319 (Kari time split and `toolMs`).** Unclear whether `calls[].ms` excludes tool time; if not, `modelMs` overstates model time. `toolMs` is missing from the v1 schema. **Required change:** state whether `ms` excludes `toolMs`, and add `toolMs` to the schema.
4. **Major. Lines 179-188 and 352 (final success rate).** "`fallback_reply` counted separately" reads two ways. "Model error rate" (Goal 3) is undefined. **Required change:** say whether `fallback_reply` is in the success rate; define model error rate and whether `validation`/`auth`/`internal` count.
5. **Major. Lines 305, 317, 334-335 (HTTP status for upstream overload vs quota).** The script stops on HTTP 429 as `quota`, but the HTTP status returned for `upstream_overloaded` is never stated (line 141 implies 502 for Gemini; nothing for chat). **Required change:** state the status in both functions, or decide on `diagnostics.outcome === 'quota'`.
6. **Major. Lines 36-37, 192, 273 (baseline is not "today's behaviour").** The 20 s limit replaces the 60 s timeout in the same deploy, so 20-60 s successes become `timeout` in the baseline. **Required change:** acknowledge it, or make the limit configurable for the baseline.
7. **Nit. Lines 32 vs 119-121.** Goal 3 lists 10 outcomes, the schema 11 (adds `auth`). Make them match.
8. **Nit. Lines 138 vs 306.** "third attempt" vs "last attempt". Use "last attempt" in both.
9. **Nit. Line 305.** "connection failure or timeout -> `timeout` or `upstream_error`" lacks one-to-one mapping; "500 config/usage errors" is vague.
10. **Nit. Lines 36, 153, 364-367.** "history" in receipt inputs is never defined, nor how `receipt-inputs.json` is captured.
11. **Nit. Line 348.** "pp.kk.vvvv" is Finnish; write DD.MM.YYYY and name which side uses it.
12. **Nit. Line 350.** "(as named)" unclear; name exact response fields; `proposal` type also covers budgets while Goal 1 says only "proposed expense".
13. **Nit. Line 306.** Map Gemini `promptTokenCount`/`candidatesTokenCount`/`cachedContentTokenCount` to `input`/`output`/`cacheRead`/`cacheWrite`; say what `cacheWrite` is for Gemini.
14. **Nit. Lines 86, 352.** Define "per-day spread".
15. **Nit. Lines 64, 281.** "aggregated results only", "seven Goldfish reviews", "EGM" need a gloss or removal.
16. **Nit. Lines 233 vs 246.** Say once that the daily quotas are "the cost limit".
17. **Nit. Lines 332, 402.** Explain "same decoding as `scripts/seed-test-data.mjs`" and the `GEMINI_MODEL` secret in one line each.
18. **Nit. Line 403.** Default behaviour of `report` without `--before`/`--after` is undefined.

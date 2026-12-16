# Measuring the AI features: latency, errors, cost and accuracy

* **Author:** Lyydi
* **Date:** 2026-12-16
* **Tracking issue:** https://github.com/Lylled/Expense-App/issues/69
* **Goldfish reviewers (BRAINSTORM, dispatched directly):** egm-design, egm-codebase-details, egm-zoom-out, egm-comprehension, egm-implementation-readiness, egm-structural, egm-inventive-catalyst. All 7 ran and reported.

## Overview

Menoluotsi has two AI features: receipt reading (`parse-receipt`, Gemini) and the Kari assistant (`chat-assistant`, Claude Sonnet 5.5 with a tool loop). Nothing measures them today. The owner wants credible numbers for a company demo day (how fast, how often it fails, what it costs, how accurate receipt reading is) and wants bad numbers to lead to real code fixes. There are no real users yet, so the numbers have to come from a repeatable benchmark run by the owner: about 50 of the owner's own receipt photos with hand-written correct answers, and a fixed set of Finnish questions sent from a test account.

Supabase already logs each edge function call with its duration (`execution_time_ms`) and HTTP status. A first look at those logs on 2026-12-16 found that 3 of 7 receipt scans failed because Gemini answered `503 model is currently experiencing high demand`. `parse-receipt` does not retry, so the user waited 3.5-5.5 s and got an error. That is the first fix candidate.

## Analysis

The seven lenses agreed on the direction (benchmark first, Gemini overload handled early, no message content stored) and found several problems that would make the demo numbers wrong, unrepeatable or misleading. They are grouped below; the lenses that raised each point are in brackets.

### 1. Kari's token and cost numbers would be too low (all lenses; verified)

`chat-assistant` calls `await client.beta.messages.toolRunner(...)` (supabase/functions/chat-assistant/index.ts:410). In SDK 1.16.0, awaiting the runner calls `runUntilDone()`, which resolves to the **last** message only (`BetaToolRunner.ts`: `then()` -> `runUntilDone()` -> `done()`). Its `usage` covers only the final model call. Every earlier tool round, each of which re-sends the whole growing conversation (including up to 500 expense rows from `get_expenses`), would be missing from the count. The iteration count is also not exposed.

Fix: iterate the runner with `for await (const message of runner)`. The runner yields one `BetaMessage` per model call, so the code can add up `input_tokens`, `output_tokens`, `cache_read_input_tokens` and `cache_creation_input_tokens`, count the rounds and time each model call. This was checked against the SDK 1.16.0 source in this session.

Related: the earlier estimate of 5-10 US cents per message is not backed for multi-tool questions. Only the static system prompt and tools are cached (index.ts:414-417), so a 4-6 round question over 500 rows could bill 60-120k uncached input tokens, roughly 12-25 cents. Nothing yet proves the cache actually hits; only `cache_read_input_tokens > 0` does. [design, codebase-details, implementation-readiness]

### 2. Failures that the logs cannot see (codebase-details, design, comprehension)

- When the tool loop hits its limit or stops on `max_tokens`, Kari answers "En osannut muodostaa vastausta..." with **HTTP 200** (index.ts:431-444). An error rate taken from log status codes undercounts these.
- The Anthropic SDK retries overloaded calls by default (`new Anthropic({ apiKey })`, index.ts:406); Gemini's plain `fetch` does not retry at all. Hidden retries inflate Kari's p95 with no visible cause, and the two features are not compared on equal terms.
- `parse-receipt` returns 502 for four different causes (lines 279, 286, 297, 304).

So each call needs an explicit outcome: `stop_reason`, whether the fallback reply was used, attempt count, and an error class from a short fixed list (for example upstream_overloaded, upstream_error, timeout, invalid_output, quota, validation, internal).

### 3. Daily limits block the benchmark, and failed scans use up quota (all lenses)

Both functions increment the user's daily counter **before** calling the model (parse-receipt/index.ts:225-237, chat-assistant/index.ts:211). The limits are 50 scans and 60 messages per user per day. Running 50 receipts several times, or a question set with repeats, hits the limit partway through, and the resulting 429 responses would pollute the error rate. The 3 failed scans on 2026-12-16 also counted against the owner's quota.

The lenses rejected a "benchmark mode" flag in the function: it would be a permanent production bypass of a cost control [structural]. The options are spreading runs over days, several test accounts, or raising `RECEIPT_DAILY_SCAN_LIMIT` / `CHAT_DAILY_MESSAGE_LIMIT` for the run window as a documented step and restoring it afterwards. Either way the harness must label 429s and leave them out of model error rates.

### 4. Where the numbers live until demo day (main disagreement)

Supabase logs are kept briefly on the free tier and one query covers at most 24 hours, so any number that exists only in the logs is gone by demo day. All lenses agree the logs can only be a cross-check. They disagree on the durable store:

- **Benchmark results file** [zoom-out, design, inventive-catalyst]: the harness already sees every number. Each function reports its own diagnostics back in the response (a `Server-Timing` header or a small metadata object, plus one structured `console.log` line) and the harness writes one content-free results file per run, tagged with date, git commit and model version. No migration, no RLS policies, no new write path. Comparisons over time become comparisons between committed results files, which is exactly the before/after evidence a fix needs.
- **Server-written database record** [structural, implementation-readiness]: one narrow table written only by the edge function through a security-definer RPC (the pattern of migrations 016 and 018), with a per-user daily cap, `on delete cascade` to `auth.users`, and a retention rule. This also captures real use later. It costs a migration, hand edits to `database.types.ts`, RLS tests, and care that a failed metrics write never breaks the response (try/catch; write after responding) and that the function works before the migration is run.

Both camps reject direct client inserts into a metrics table: RLS controls who owns a row, not how many rows there are.

**Decision (author, 2026-12-16):** results files only. The harness is the system of record; no metrics table.

### 5. Reproducibility of the benchmark (design, codebase-details, implementation-readiness, comprehension)

- `gemini-flash-lite-latest` is a moving alias (parse-receipt:28), and both models can be swapped through env. Record the model the API reports for each call (Gemini's `modelVersion`, Anthropic's `model`) and Gemini's `usageMetadata`, which the function currently throws away (lines 291-292).
- Receipt categories depend on the `categories` and `history` the client sends (up to 150 history rows). Freeze those inputs as fixtures for every run.
- The app sends the full camera image at JPEG quality 0.8 with no resizing (src/lib/receipt-scan.ts:13, 67-74), up to about 20 MB base64. The benchmark must send the same bytes the app sends, and record payload size per call. Upload time on mobile probably dominates client-perceived receipt latency.
- Gemini load varies by time of day; spread runs over different times.
- Seed the test account's data with a deterministic script (precedent: `scripts/seed-test-data.mjs`) so questions have stable correct answers.

### 6. The ground truth does not match the response shape (codebase-details)

`parse-receipt` returns `storeName`, `date` (pp.kk.vvvv), `total` and `items[]` with a per-item `suggestedCategoryId`. There is no receipt-level category. The receipt screen also hides a missing date by filling in today (`data.date ?? todayAsFinnishDate()`, receipt-scan.tsx:121). Accuracy must be measured on the function's response after `normalizeParsedReceipt`, not on screen state, and the matching rules must be written before the first run: amount exact to the cent, date normalised, store name normalised or fuzzy, category per item and treated as indicative.

### 7. Honest statistics (all lenses)

- With n around 50-150, p99 is effectively the maximum and p95 rests on 2-3 values. Report the median and max with n; report p95 only from about n >= 100; report p99 only from several hundred samples.
- Repeating the same 50 receipts measures latency and noise, not accuracy on more receipts. Report accuracy over the 50 distinct receipts with a confidence interval (at n = 50, an observed 90% has a 95% interval of roughly +/-8-9 points) and run-to-run agreement as a separate stability number.
- "Latency" means three things: server time from the logs, client-perceived time, and the model's share. Pick one headline number and define it in words (for example "from choosing the photo to a filled-in form"), and show the breakdown (network, function, model) under it.
- Break Kari's latency down by question type (lookup, multi-tool, chart, propose). One median across all types hides the cause. The initial target of p50 < 5 s is probably not reachable with non-streaming Sonnet and 2-3 model calls per question; set per-type targets after a pilot. Separate cold and warm calls (a module-level `let warm = false` flag is enough).
- Report first-attempt success and final success separately once retries exist; a retry improves success and worsens p95.

### 8. Measure the baseline before fixing (structural, comprehension, implementation-readiness)

The strongest demo story is before/after for the Gemini retry. If the retry ships before a baseline run, that comparison is lost. Order: baseline run, fix, rerun under the same conditions.

The retry itself [design, inventive-catalyst, codebase-details]: at most 2 retries, only on 429/500/503/UNAVAILABLE, exponential backoff with jitter, inside a total deadline that fits the latency target (the current per-call timeout is 60 s, parse-receipt:35), optionally a second Gemini model on the last attempt. Record attempts and the model that answered. Decide whether a scan that fails upstream after all attempts gives the quota back (refund only on server-decided upstream 5xx, never on client request) and that a retry inside one request does not bump the counter again.

### 9. Scope is larger than the decisions it serves (zoom-out, structural, comprehension, implementation-readiness, inventive-catalyst)

General app performance (startup time, three screen load times, Supabase query durations, web Core Web Vitals) is a separate project. The codebase has no telemetry or vitals code at all, and it would touch many screens to produce one demo slide. The behaviour metrics (how often users correct scanned fields, how often assistant proposals are accepted) are designed to stay empty until real users exist; field names and screens will change before then. Most lenses recommend deferring both and, if a web number is wanted for the demo, taking one Lighthouse measurement by hand. If behaviour metrics are built later, the denominator for proposal acceptance must be proposals the server showed (`collected.proposedExpense/proposedBudget`), because a dismissed card produces no event today.

### 10. Cost reporting (design, zoom-out, structural, comprehension)

- Store raw token counts and the resolved model, and compute cost at report time from a dated price table. Prices hard-coded in a function go stale silently.
- Gemini cost per receipt is a fraction of a cent; Claude is the only real cost driver.
- Run a pilot of about 10 questions per type first and size the budget from the summed usage. The 30-50 EUR budget is probably more than needed; spend the surplus on the rerun after fixes.
- Use a separate Anthropic API key or workspace with a hard spend limit for benchmark runs, and cross-check totals against the Anthropic Console usage view.
- Show one currency with the price date, and add a "cost per user per month" estimate with its assumptions, which is what a company audience asks.

### 11. Kari's answer quality, privacy and demo-day risks

- Assert on structured outputs rather than judging free text: expected tool use, presence of a chart or proposal card, and the correct number from the seeded data. Say openly on demo day that free-text quality is not measured; no LLM judge. [inventive-catalyst, comprehension, implementation-readiness]
- Receipt photos and ground truth contain amounts and store names: keep them in a gitignored folder outside the repository and commit only aggregated results. Tag benchmark runs with a run id and never confirm proposal cards from the harness. [structural, design, implementation-readiness]
- The free-tier project has been paused for inactivity before (sign-in returned HTTP 526). Check the project is active and make a warm-up call before each run and before the demo. [design]
- Add a short glossary for the audience (p50 in plain words: "half of the calls finished in under X seconds", cold start, tool round). [comprehension]

### Ideal Final Result

Each AI response reports its own timings, summed tokens, attempts, model version and outcome class, with no content. One local command runs the frozen benchmark against a test account and writes a dated, versioned, content-free results file with the median, p95 where n allows, max, n, per-field accuracy with a confidence interval, and cost per call. Fixes such as the Gemini retry are proven by comparing two results files. No new client-writable table exists.

## Goals vs. Non-Goals

* **In-Scope Goals:**
  * Latency of both AI features, with one defined headline number and a breakdown, reported honestly with n.
  * Error rate by class, including HTTP 200 fallbacks, hidden SDK retries and quota responses kept separate.
  * Summed tokens per call and cost computed at report time.
  * Receipt field accuracy against hand-written ground truth, with written matching rules.
  * Structured correctness checks for the fixed question set.
  * A repeatable benchmark harness with frozen inputs and a results file per run.
  * A baseline run, then the Gemini 503 retry (with the quota decision), then a rerun.
* **Out-of-Scope Non-Goals:**
  * General app performance instrumentation (startup, screen load times, query durations, Core Web Vitals). At most one manual Lighthouse run.
  * Behaviour metrics that need real users (correction rate, proposal acceptance).
  * Direct client inserts into any metrics table.
  * A "benchmark mode" that bypasses daily limits in code.
  * p99 at small sample sizes.
  * An LLM judge for free-text answer quality.
  * A database table for metrics (decided: results files only).
  * Storing message content, receipt values, amounts or store names in any metric.

## Alternatives Weighed

* **Supabase logs as the only source of server latency.** Rejected by author after review: logs are kept briefly on the free tier and cannot be queried beyond 24 hours, so they will not survive to demo day. Kept as a cross-check.
* **Client-writable metrics table protected only by RLS.** Rejected by author after review: RLS limits row ownership, not volume, so it opens an unbounded write path; the benchmark harness already sees every number.
* **Reading Kari's tokens from the awaited `toolRunner` result.** Rejected by author after review: in SDK 1.16.0 it returns only the last model call's usage.
* **A benchmark-mode flag in the edge functions to skip daily limits.** Rejected by author after review: it would be a permanent production bypass of a cost control.
* **Reporting p50/p95/p99 for every run.** Rejected by author after review: p99 and even p95 are not meaningful at n = 50-150.
* **Hard-coding prices in the functions to store cost per row.** Rejected by author after review: prices and the model alias change, freezing stale costs into old rows.
* **Instrumenting general app performance and behaviour metrics now.** Deferred by author after review: they serve no current decision and would stay empty or touch many screens.
* **Fixing the Gemini retry immediately.** Deferred by author after review until a baseline run exists, so the demo can show before and after.

## Key Decisions & Staging for Next Steps

Decisions to settle in `/egm:egm-draft`:

1. **Durable store - decided (author, 2026-12-16):** benchmark results files only. No new table, no migration 022 for metrics, no RLS changes. A server-written table can be reconsidered once there are real users.
2. **How diagnostics leave the functions:** response metadata or a `Server-Timing` header (the latter needs `Access-Control-Expose-Headers` for web), plus one structured log line per call as a cross-check.
3. **Daily limits during benchmark runs:** spread over days, several test accounts, or a temporary env raise with a documented restore step.
4. **Gemini retry policy and quota rule:** retry count, total deadline, optional fallback model, and whether a scan that fails upstream returns its quota.
5. **Headline latency definition** and per-question-type targets, set after a pilot run.
6. **Reporting rule** for percentiles and accuracy (thresholds of n for p95 and p99; confidence interval for accuracy).
7. **Where photos and ground truth live** (gitignored folder) and the results file schema.
8. **Benchmark budget and API key:** pilot-based budget, separate key with a spend limit.

Proposed staging:

* **Stage 0 - Diagnostics in the functions:** iterate the tool runner and sum usage; capture model version, Gemini `usageMetadata`, attempts, `stop_reason`, outcome class, server timings, a request id and a cold-start flag; emit them without content and without ever blocking the response.
* **Stage 1 - Harness and baseline:** fixtures (photos, ground truth, frozen categories and history, seeded test account), matching rules, one-command run, results file, pilot to size the budget, then the baseline run.
* **Stage 2 - First fix:** Gemini retry and the quota decision, then a rerun under the same conditions.
* **Stage 3 - Fixes driven by the numbers:** likely candidates are resizing the receipt image before upload, compact or aggregated `get_expenses` output, a cache breakpoint after tool results, and streaming for Kari (adding time to first token as a metric).
* **Later, separate issues:** general app performance and behaviour metrics, once there is a decision or real users to serve.

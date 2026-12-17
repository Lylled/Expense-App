# Measuring the AI features: latency, errors, cost and accuracy

*   **Author:** Lyydi
*   **Status:** Superseded. This is the EGM drafting artifact from before the review and is not in force; it still contains choices the review rejected (for example `categories: [{ id, name }]` and the fallback model). The accepted design is [ai-feature-measurement.md](../designs/ai-feature-measurement.md).
*   **Date:** 2026-12-16
*   **Predecessor:** [concepts_brief.md](./concepts_brief.md)
*   **Tracking issue:** https://github.com/Lylled/Expense-App/issues/69

--------------------------------------------------------------------------------

## Overview

Menoluotsi has two features that call an external AI model. **Receipt reading** (`supabase/functions/parse-receipt`) sends a photo to Gemini and fills in an expense form. **Kari**, the assistant (`supabase/functions/chat-assistant`), answers questions about the user's spending with Claude Sonnet 5.5, looking up data through a tool loop of up to 8 model calls per question.

Nothing measures how fast these features are, how often they fail, what they cost or how accurately receipts are read. This design adds that measurement in a form that works with no real users: a benchmark the owner runs on demand against a test account, using the owner's own receipt photos and a fixed set of questions with known answers. Each run writes one results file. The files are the record that survives to the company demo day, and comparing two files shows whether a code change helped.

## The Problem

The owner will present the app at a company demo day and wants to say, with evidence, how the AI features perform. Today that is not possible, for four reasons:

1.  **No numbers exist.** The only data is Supabase's own request log, which records each function call's duration and HTTP status. The free tier keeps those logs only briefly, and one query covers at most 24 hours, so nothing from the logs will still be there on demo day.
2.  **Some numbers the code could report today would be wrong.** Kari's code waits for the tool loop to finish and keeps only the last model reply (`chat-assistant/index.ts:410`). That reply's token count covers only the last of up to 8 model calls, so any cost figure built on it would be too low, most of all for the questions that cost the most. Some of Kari's failures are also returned as HTTP 200 with a fallback sentence (`index.ts:431-444`), so a log-based error rate misses them.
3.  **A real reliability problem is already visible but unmeasured.** On 2026-12-16, 3 of 7 receipt scans failed because Gemini answered "503, model is experiencing high demand". `parse-receipt` does not retry, so the user waited 3.5-5.5 seconds and got an error. Each failed scan also used up one of the user's 50 daily scans, because the counter is increased before Gemini is called (`parse-receipt/index.ts:225-237`).
4.  **There are no users to measure.** Any number has to come from a run the owner controls. That run must be repeatable, or a later comparison cannot tell whether a change in the numbers came from a code fix, a different model version behind the same alias, different photos or the time of day.

The solution is a benchmark script plus small changes inside the two edge functions so that each response reports its own timings, token usage, attempts, model version and outcome. Then come a baseline run, the first fix (retrying Gemini overload errors), and a second run that shows the effect of the fix.

## Goals

1.  **Latency with one clear headline number per feature.** For receipts: time from sending the photo to receiving the parsed result. For Kari: time from sending the question to receiving the answer. Each run also reports a breakdown into time spent in the model call(s) and the rest (network and function). This headline does not include picking the photo or drawing the form in the app, so the time a user experiences is somewhat longer; the demo says so in words (author's decision, 2026-12-17). Kari is reported separately per question type (simple lookup, multi-tool, chart, proposed expense).
2.  **Honest summary statistics.** Every latency summary shows n (number of calls), the median and the maximum. p95 is shown only when n >= 100. p99 is shown only when n >= 500.
3.  **Error rate by cause.** Each call ends in exactly one outcome from a fixed list (success, success after retry, model overloaded, other model error, timeout, invalid model output, assistant fallback reply, quota limit, validation error, internal error). Quota-limit (HTTP 429) responses are counted but kept out of the model error rate.
4.  **Accurate token counts and cost.** Kari's tokens are summed over every model call in the tool loop, including cache reads and cache writes. Cost is computed when the report is made, from the stored token counts and a dated price table, not stored as a fixed number.
5.  **Receipt field accuracy against known answers.** For each of about 50 distinct receipts: total amount, date and store name compared with hand-written correct values using rules fixed before the first run; per-item category reported as an indicative figure. Accuracy is reported with its 95% confidence interval.
6.  **Kari correctness on structured checks.** For each fixed question: did the answer contain the expected number from the seeded test data, did it include a chart or proposal card when one was expected.
7.  **Repeatability.** Every run records the git commit, the model version each API actually used, the date and time, and a fixture-set version. Inputs that affect results (photos as the app sends them, the category list and history sent with each scan, the test account's data) are frozen.
8.  **Before/after evidence for the first fix.** A baseline run before the Gemini retry change and a second run after it, under the same conditions, with both results files kept.

## Non-Goals

*   **No database table for metrics.** Results live only in benchmark results files (author's decision, 2026-12-16). No migration, no RLS changes, no new write path from the app.
*   **No metrics from real use.** The app itself records nothing new. Measuring real users (for example how often they correct a scanned field, or accept Kari's proposals) waits until there are real users.
*   **No general app performance measurement.** App startup time, screen load times, database query durations and web Core Web Vitals are out of scope. If a web number is wanted for the demo, one Lighthouse run by hand is enough.
*   **No code path that bypasses the daily usage limits.** The benchmark works within the existing limits or with a documented temporary change to their settings.
*   **No storing of content.** No metric or results file contains message text, receipt amounts, dates or store names. Receipt photos and their correct answers stay outside the git repository.
*   **No AI judge for Kari's free-text answers.** Only the structured checks in Goal 6 are made; the quality of the wording is not scored.
*   **No fixes beyond the Gemini retry in this design.** Other improvements (smaller photo uploads, smaller `get_expenses` results, prompt caching changes, streaming) are chosen later from what the numbers show, each as its own change.

## Open Questions

*   **Fallback Gemini model**: which pinned model version `GEMINI_FALLBACK_MODEL` names. Chosen after the baseline run, by benchmarking the candidate on the same receipts.
*   **Benchmark budget**: sized from the pilot run's summed token usage (see Technical Plan, "Cost control").
*   **Latency targets per question type**: set after the pilot run, from its median and max per type. The initial targets from the brainstorm (Kari median under 5 s, receipt median under 4 s) are not adopted until then.
*   **Claude retry visibility**: the Anthropic SDK retries overloaded calls internally and does not report how many times. Accepted as a known limit for now (see Technical Plan).

## Decisions Made During Drafting

All decided by the author on 2026-12-16/17.

*   **Diagnostics transport**: a `diagnostics` field in every JSON response of both functions (success and error), plus the same object as one log line. Not response headers, not logs only.
*   **Daily limits**: benchmark runs are spread over several days, one pass per day on one test account. No limit is raised and no extra accounts are created.
*   **Gemini retry**: up to two retries on overload and connection errors, within a 20-second limit for the whole request; the last attempt uses a fallback model when `GEMINI_FALLBACK_MODEL` is set.
*   **Image re-encoding**: `sharp`, as a dependency of a separate `benchmark/package.json` so CI does not install it.
*   **Committed results**: per-call `calls.jsonl` files and reports are both committed (they hold no content); the brief's "aggregated results only" was changed because the baseline cannot be re-run later.
*   **Latency headline**: time from sending the request to receiving the response, not from picking the photo; the demo states the difference in words.
*   **Quota on failed scans**: unchanged. Every accepted request uses one scan from the daily quota, also when all attempts fail. Retries inside one request do not use more.

## Critical User Journeys (CUJs)

### CUJ 1: Owner runs the daily receipt benchmark

*   **Given**: the fixtures folder holds about 50 receipt photos, a CSV of their correct values and a frozen copy of the category list and history; the test account has not scanned today; the Supabase project is active.
*   **When**: the owner runs `node benchmark/run.mjs receipts`.
*   **Then**: the script sends each photo once to `parse-receipt` as the test user, measures the time of each call, reads the `diagnostics` field, compares the parsed fields with the CSV, and writes a new run folder under `benchmark/results/` containing one line per call and a run header (date, git commit, fixture version). No photo content, amount, date or store name is written. If the daily quota runs out, the remaining calls are recorded as `quota` and the run stops.

### CUJ 2: Owner runs the daily Kari benchmark

*   **Given**: the test account holds the seeded expense data; the question file lists each question with its type and its checks.
*   **When**: the owner runs `node benchmark/run.mjs chat`.
*   **Then**: each question is sent as a new single-message conversation. The script records timing and `diagnostics`, computes the expected numbers from the test account's own data at run time, checks the answer and any chart or proposal card, and writes a run folder. It never confirms a proposal card, so the test account's data does not change.

### CUJ 3: Owner compares before and after a fix

*   **Given**: run folders from several baseline days and several days after the Gemini retry change.
*   **When**: the owner runs `node benchmark/run.mjs report --before <run ids> --after <run ids>`.
*   **Then**: the script writes a Markdown report with, per feature and per question type: n, median, max, p95 when n >= 100, p99 when n >= 500, the model-call share of the time, outcome counts, first-attempt and final success rates, per-day spread, token totals and cost from the dated price table, and receipt field accuracy with 95% confidence intervals.

## Technical Plan (Architecture)

### Components

```text
 owner's computer                           Supabase (production project)
 ┌────────────────────────────┐            ┌──────────────────────────────────┐
 │ benchmark/run.mjs          │  HTTPS     │ parse-receipt  ──► Gemini         │
 │  receipts | chat | report  │──────────► │   (retry, fallback model)        │
 │                            │ ◄──────────│ chat-assistant ──► Claude         │
 │  reads  benchmark/fixtures │  JSON with │   (tool loop, summed usage)      │
 │  (gitignored)              │ diagnostics│                                  │
 │  writes benchmark/results  │            │ each response: { ..., diagnostics }│
 │  (committed, no content)   │            │ each call: one console.log line  │
 └────────────────────────────┘            └──────────────────────────────────┘
          │ test user's own session (anon key + password sign-in, RLS applies)
          ▼
   reads the test account's expenses to compute Kari's expected answers
```

There is no new server component and no database change. The work has three parts.

### Part 1: Diagnostics in both edge functions

Each function builds one `diagnostics` object while it handles a request and attaches it to every response it returns, including errors. The object holds only numbers, identifiers and short fixed words. Proposed shape, version 1:

```text
diagnostics = {
  v: 1,
  requestId:   random UUID created at the start of the request,
  fn:          "parse-receipt" | "chat-assistant",
  outcome:     one of: success, success_after_retry, upstream_overloaded,
               upstream_error, timeout, invalid_output, fallback_reply,
               quota, validation, auth, internal,
  httpStatus:  status code of this response,
  coldStart:   true on the first request this function instance handles,
  totalMs:     time from the start of the handler to the response,
  modelMs:     total time spent waiting for the AI model,
  calls: [     one entry per model call (Gemini attempt or Claude tool round)
    { model: version the API reported, ms, status or stopReason,
      tokens: { input, output, cacheRead, cacheWrite } }
  ],
  requestBytes: size of the request body (parse-receipt only)
}
```

The same object is written once per request with `console.log` as a JSON line, so it can be cross-checked against Supabase's own request log during the 24 hours the log is searchable. Neither the response field nor the log line contains message text, receipt contents, amounts, dates, store names or user ids.

**`parse-receipt` changes**

*   The single Gemini `fetch` becomes a loop of at most `GEMINI_MAX_ATTEMPTS` attempts (a function secret, default 3; setting it to 1 turns retries off without a redeploy). An attempt is retried only on HTTP 429, 500 or 503, or a connection failure. Waits between attempts are about 1 s and then 2 s, each with up to 30% random extra. The whole request has a 20-second limit; each attempt's timeout is the time left, replacing today's fixed 60 seconds. When `GEMINI_FALLBACK_MODEL` is set, the third attempt uses that model.
*   Each attempt's model version (`modelVersion` from Gemini's response) and token counts (`usageMetadata`, discarded today) go into `calls`.
*   The daily counter is still increased once per accepted request, before the first attempt. Retries do not increase it.
*   Every existing `jsonResponse(...)` call passes the diagnostics; the four different 502 cases get distinct outcome words.

**`chat-assistant` changes**

*   Instead of awaiting the tool runner (which returns only the last model reply, so its token count covers only the last call), the function loops over the runner with `for await`. Each model reply adds one entry to `calls` with its time, `stop_reason` and full usage, including cache reads and cache writes. The final reply is the last item of the loop, so the answer shown to the user does not change.
*   When the final reply has no text and the fallback sentence is returned, the outcome is `fallback_reply`, although the HTTP status stays 200.
*   The Anthropic SDK retries overloaded calls internally and does not report how many times. The function sets the client's retry count explicitly (to today's default, 2) so it is fixed and documented; a call that needed internal retries shows up as a long `ms` for that round, not as a separate attempt.

### Part 2: The benchmark script

One Node script, `benchmark/run.mjs`, following the pattern of `scripts/seed-test-data.mjs`: it reads the Supabase URL and anon key from `.env.local`, signs in as the test account with `BENCH_EMAIL` and `BENCH_PASSWORD`, and calls the deployed functions over HTTPS with that user's token, so the same RLS, quota and code paths apply as in the app.

*   **Receipt photos are sent the way the app sends them.** The app re-encodes the camera photo as JPEG at quality 0.8 at full resolution. The script re-encodes each fixture photo the same way with `sharp` before sending (re-encoding happens before the timer starts), so request size and upload time match. `sharp` is a dependency of a separate `benchmark/package.json`, so the app and CI never install it. It sends the frozen `categories` and `history` from the fixtures, not the account's live data, so category suggestions are comparable between runs.
*   **Expected answers for Kari are computed at run time** from the test account's own expenses (read through supabase-js with the user's session), because the seed script varies amounts. Each question in the question file names its type and its checks, for example "answer contains the sum of category X for month Y", "a chart is returned", "an expense proposal is returned". The script never confirms a proposal.
*   **Order and pacing.** Calls are sent one at a time, never in parallel, so each latency is that of a single user. Before a run the script makes one warm-up call that is recorded but marked as warm-up, and checks the project is reachable; a paused project stops the run with a clear message.
*   **Pure logic in a separate module.** Percentiles, the 95% confidence interval for accuracy (Wilson interval), field matching rules and cost computation live in `benchmark/lib.js` as plain CommonJS functions, covered by Jest tests in `benchmark/lib.test.js`, which the root `npm test` already picks up.

**Field matching rules (fixed before the first run)**

*   Total: equal to the cent after parsing both as numbers.
*   Date: equal as calendar dates; a missing date counts as wrong. The comparison uses the function's response, not the app screen, which fills a missing date with today.
*   Store name: equal after lower-casing, removing punctuation and common suffixes such as "Oy" and "Ab", and collapsing spaces.
*   Category: per receipt line item, compared by category name through the frozen category list; reported as indicative only.

### Part 3: Results files and the report

```text
benchmark/
  fixtures/            gitignored: photos, receipts.csv, receipt-inputs.json,
                       questions.json, FIXTURE_VERSION
  results/             committed
    2026-12-18-receipts-01/
      run.json         date and time, git commit, fixture version, function, notes
      calls.jsonl      one line per call: receipt or question id, client ms,
                       HTTP status, diagnostics, per-field match results (true/false)
    report-2026-12-28.md
```

The `report` command reads any set of run folders and writes the Markdown report described in CUJ 3. Costs are computed only in the report, from `benchmark/prices.json`, which lists each model's price per million tokens with the date the prices were checked. Results files hold only ids, numbers and true/false values, so they can be committed; the photos and correct values never leave the gitignored folder.

### Cost control

The script calls the deployed function, which uses the project's own Anthropic key, so a separate key for the benchmark is not possible without changing the function's settings. Instead:

*   The owner sets a monthly spend limit on the Anthropic workspace in the Anthropic Console before the first run.
*   The first run is a pilot of about 10 questions per type. Its report gives the real cost per question type, and the total budget is decided from that.
*   Every run prints its own token totals and estimated cost at the end.

### Rollout order

1.  Deploy both changed functions (pasted into the Supabase dashboard, as usual). The app ignores the new `diagnostics` field, so it needs no change and no release.
2.  Set the `GEMINI_MAX_ATTEMPTS` secret to 1, freeze fixtures and run the baseline on several days. The baseline then measures today's behaviour (one attempt, no fallback) with the new diagnostics.
3.  Delete the secret (default 3 attempts) and, once chosen, set `GEMINI_FALLBACK_MODEL`.
4.  Run the same benchmark on several days after the retry change and write the before/after report.

Rollback for each function is pasting the previous version back into the dashboard; the previous version is tagged in git before each deploy.

## Alternatives Considered

### Alternative A: Supabase request logs as the source of server latency

*   **Pros**: Already recorded for every call (`execution_time_ms`, HTTP status); no code change.
*   **Cons**: The free tier keeps the logs only briefly and one query covers at most 24 hours, so nothing would remain on demo day. The logs also record HTTP 200 for Kari's fallback replies, and they hold no token counts, model versions or attempts.
*   **Reason for Rejection**: Rejected by author: the numbers would not survive until demo day and would misreport some failures as successes. Kept as a cross-check through the diagnostics log line.

### Alternative B: A database table for metrics

*   **Pros**: Would also capture real use later; numbers queryable with SQL.
*   **Cons**: Needs a migration, hand edits to `database.types.ts`, RLS tests, a retention rule and care that a failed write never breaks a response. If the app wrote rows directly, RLS would limit who owns a row but not how many rows are written. With no real users, the benchmark script already sees every number.
*   **Reason for Rejection**: Rejected by author (2026-12-16): results files only. To be reconsidered when there are real users.

### Alternative C: Diagnostics in response headers

*   **Pros**: The response body stays unchanged for the app; `Server-Timing` is a standard that browser developer tools display.
*   **Cons**: The web build can read the headers only if `Access-Control-Expose-Headers` is added; header size and character limits restrict content; it is unverified whether Supabase's edge gateway passes custom headers through unchanged.
*   **Reason for Rejection**: Rejected by author: the gateway behaviour is an unverified risk, and the JSON field works the same way for the app, the web build and the script.

### Alternative D: Diagnostics only in a log line, fetched by the script

*   **Pros**: Responses do not change at all.
*   **Cons**: The script would need a Supabase management token, which can do far more than the test account (including deleting the project); logs must be fetched within 24 hours and may arrive late; the log format is internal to Supabase and can change.
*   **Reason for Rejection**: Rejected by author: too much privilege for a measurement script and too easy to lose data.

### Alternative E: Reading Kari's tokens from the awaited tool runner

*   **Pros**: No change to how `chat-assistant` calls Claude.
*   **Cons**: In SDK 1.16.0, awaiting the runner returns only the last model reply, whose usage covers only the last of up to 8 calls.
*   **Reason for Rejection**: Rejected by author: the cost figures would be too low, most of all for the most expensive questions.

### Alternative F: Several test accounts, or temporarily raised daily limits

*   **Pros**: A whole before/after comparison could run in one day.
*   **Cons**: Several accounts have different category ids, need manual creation and confirmation, and their data can drift apart. Raising the limits through the function settings affects every user, the script cannot check that the limits were restored, and a forgotten restore leaves the cost limit off.
*   **Reason for Rejection**: Rejected by author: runs are spread over several days on one account; there is no deadline, and production limits are never touched. A "benchmark mode" in the function code that skips the limits was rejected earlier as a permanent production bypass.

### Alternative G: Retrying Gemini with the same model only, or with one short retry

*   **Pros**: Simpler; accuracy numbers stay tied to one model. A single retry within 10 seconds keeps waiting time close to the latency target.
*   **Cons**: Gemini's error says that this particular model is overloaded, so repeating the same model during a spike is the least likely attempt to succeed; Gemini also took 3.5-5.5 seconds to return each overload error.
*   **Reason for Rejection**: Rejected by author: the last attempt uses a configurable fallback model; with the setting empty, behaviour equals the same-model retry.

### Alternative H: Giving the quota back when a scan fails

*   **Pros**: A user does not lose scans during a Gemini outage.
*   **Cons**: Refunding through a new database function: edge functions use the user's own token, so the user could call that function directly and reset their own counter, bypassing the cost limit; preventing that needs the service-role key or a one-time receipt mechanism, plus a migration. Counting only after the Gemini call: no migration, but a burst of parallel requests can pass the check before any count is stored.
*   **Reason for Rejection**: Rejected by author: both weaken the cost limit added in the previous security review. Retries and the fallback model already remove most failures. If lost quota becomes a real problem, counting after the call is the cheapest change.

### Alternative I: A separate Anthropic API key with a spend limit for the benchmark

*   **Pros**: Benchmark spending isolated and capped.
*   **Cons**: The script calls the deployed function, which uses the project's own key; a separate key would require changing the function's settings for every run.
*   **Reason for Rejection**: Rejected by author: replaced by a monthly spend limit on the Anthropic workspace and a pilot run that sizes the budget.

### Alternative J: Reporting p50/p95/p99 for every run, and an AI judge for Kari's answers

*   **Pros**: Familiar figures; a score for answer wording.
*   **Cons**: With 50-150 calls, p99 is the slowest single call and p95 rests on two or three values. An AI judge adds cost and its own unreliability.
*   **Reason for Rejection**: Rejected by author: p95 is shown from n >= 100 and p99 from n >= 500; Kari is checked only on structured facts (expected numbers, chart, proposal card).

### Alternative K: Instrumenting general app performance and real-user behaviour now

*   **Pros**: More to show on demo day.
*   **Cons**: Touches many screens, adds a write path from the app, and the behaviour metrics would stay empty until there are users.
*   **Reason for Rejection**: Rejected by author: out of scope; separate issues later.

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **Privacy**: The `diagnostics` object and every results file contain only ids, numbers, model names, fixed outcome words and true/false match results. No message text, receipt contents, amounts, dates, store names, user ids or email addresses. Receipt photos and their correct values stay in the gitignored `benchmark/fixtures/` folder. Test account credentials come from environment variables and are never written to results.
*   **Exposure of internals**: Every app user can see the `diagnostics` field (for example in browser developer tools): model versions, token counts and timings. Accepted by the author; it contains no secrets and no other user's data.
*   **No effect on the response when diagnostics fail**: Building or logging diagnostics must never change the answer or status a user gets. Any error while building them is caught; the response then carries `diagnostics: null`.
*   **Latency budget of the retry**: The 20-second limit for the whole `parse-receipt` request replaces today's 60-second Gemini timeout, so the worst case for a user gets shorter, not longer.
*   **Cost**: Benchmark runs are paced one call at a time and limited by the existing daily quotas (50 scans, 60 messages per day). A monthly spend limit on the Anthropic workspace caps the worst case.
*   **Rollout and rollback**: No database change. Each function is rolled back by pasting its previous version, tagged in git before deploying. `GEMINI_MAX_ATTEMPTS=1` restores today's single-attempt behaviour without a redeploy.

--------------------------------------------------------------------------------

### Additional Resources

*   [concepts_brief.md](./concepts_brief.md): the brainstorm brief and the seven Goldfish reviews behind this design.
*   Supabase request log query from 2026-12-16 showing 3 of 7 `parse-receipt` calls failing with Gemini 503.
*   `@anthropic-ai/sdk` 1.16.0 source, `src/lib/tools/BetaToolRunner.ts`: awaiting the runner resolves to the last message only; iterating yields one message per model call.

### Future Improvements

*   **Fixes chosen from the numbers**: resizing the receipt photo before upload, smaller or aggregated `get_expenses` results, a cache breakpoint after tool results, streaming Kari's answers (then also measuring time to first text).
*   **Counting a scan only after the Gemini call**, if lost quota during outages becomes a real problem.
*   **A metrics table written by the server**, once there are real users.
*   **General app performance and real-user behaviour metrics**, as separate issues.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

### Target Files to Create/Modify

#### 1. `supabase/functions/parse-receipt/index.ts` (Modify)

*   **Type / Scope**: Deno edge function.
*   **Proposed Changes**:
    *   Top-of-file comment: document the new optional secrets `GEMINI_MAX_ATTEMPTS` (default 3, minimum 1) and `GEMINI_FALLBACK_MODEL` (a pinned model version, unset by default), and the `diagnostics` field in every response.
    *   Module level: `let warm = false` for the cold-start flag; constants for the retry waits (1000 ms, 2000 ms, up to 30% random extra) and the 20-second request limit (replaces `GEMINI_TIMEOUT_MS` of 60 s).
    *   New local helpers in the same file (no shared imports, by convention): `newDiagnostics(fn)` creates the object with `requestId = crypto.randomUUID()`, `coldStart = !warm`, and the start time; `finishDiagnostics(d, outcome, httpStatus)` fills `totalMs`, `modelMs` (sum of `calls[].ms`) and logs the object as one JSON line with `console.log`.
    *   `jsonResponse(body, status, diagnostics)`: adds `diagnostics` to the body object. All 14 existing call sites pass it, each with its outcome word: 401 -> `auth`, 400 -> `validation`, 429 -> `quota`, 500 config/usage errors -> `internal`, Gemini connection failure or timeout -> `timeout` or `upstream_error`, Gemini 429/503 after the last attempt -> `upstream_overloaded`, other Gemini HTTP errors -> `upstream_error`, empty or unparsable Gemini output -> `invalid_output`, success on the first attempt -> `success`, success on a later attempt -> `success_after_retry`.
    *   Gemini call: a loop of up to `GEMINI_MAX_ATTEMPTS` attempts. Retry only on HTTP 429, 500, 503 or a connection error; stop when the remaining time to the 20-second limit is shorter than the next wait. Each attempt's timeout is the remaining time. The last attempt uses `GEMINI_FALLBACK_MODEL` when it is set and there is more than one attempt. For each attempt push `{ model: response modelVersion or the requested model name, ms, status, tokens from usageMetadata (promptTokenCount, candidatesTokenCount, cachedContentTokenCount) }` to `calls`.
    *   `requestBytes`: length of the raw request body text.
    *   The usage counter call stays where it is (once per request, before the first attempt).
    *   Existing `console.error` lines stay unchanged.

#### 2. `supabase/functions/chat-assistant/index.ts` (Modify)

*   **Type / Scope**: Deno edge function.
*   **Proposed Changes**:
    *   Top-of-file comment: document the `diagnostics` field.
    *   Same cold-start flag and `newDiagnostics` / `finishDiagnostics` helpers as in `parse-receipt` (copied, by convention).
    *   `jsonResponse(body, status, diagnostics)` with outcome words for all existing call sites: 401 -> `auth`, 400 -> `validation`, 429 -> `quota`, 500 -> `internal`, Claude `APIError` -> `upstream_overloaded` when its status is 429 or 529, otherwise `upstream_error`; other thrown errors -> `internal`.
    *   `new Anthropic({ apiKey, maxRetries: 2 })`: the SDK default, written out so it is fixed and documented.
    *   Replace `finalMessage = await client.beta.messages.toolRunner({...})` with: create the runner with the same parameters; `for await (const message of runner)` record the time since the previous model reply (or since the call started) and push `{ model: message.model, ms, stopReason: message.stop_reason, tokens: { input: usage.input_tokens, output: usage.output_tokens, cacheRead: usage.cache_read_input_tokens, cacheWrite: usage.cache_creation_input_tokens } }` to `calls`; keep the last message as `finalMessage`. Tool execution time falls between replies and is therefore counted in the next call's `ms`; to separate it, also record the time each yielded message arrives and the time the loop resumes, and store tool time as `toolMs` on the entry. The `try/catch` around the call stays.
    *   When `replyText` is empty and the fallback sentence is used, outcome `fallback_reply`; otherwise `success`. HTTP status stays 200 in both cases.

#### 3. `benchmark/package.json` (Create)

*   **Type / Scope**: Separate npm package for the benchmark only.
*   **Proposed Changes**: `"private": true`, no `"type"` field (CommonJS default, so `lib.js` loads under Jest), dependency `sharp` (current major). Setup: `npm install --prefix benchmark`. The script resolves `sharp` from `benchmark/node_modules` and `@supabase/supabase-js` from the root `node_modules`.

#### 4. `benchmark/run.mjs` (Create)

*   **Type / Scope**: Node CLI script, run from the project root.
*   **Proposed Changes**:
    *   Commands: `receipts`, `chat`, `report`. Options: `--limit <n>` (pilot runs), `--notes "<text>"` (stored in `run.json`), `--before <ids>` / `--after <ids>` for `report`.
    *   Setup: read `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` from `.env.local` (same decoding as `scripts/seed-test-data.mjs`), sign in with `BENCH_EMAIL` / `BENCH_PASSWORD`. Read `benchmark/fixtures/FIXTURE_VERSION`. Get the git commit with `git rev-parse --short HEAD`.
    *   Reachability check and warm-up: one call (a small fixture image for `receipts`, a short question for `chat`), stored with `warmup: true` and left out of the report. A connection failure or HTTP 526/503 from Supabase stops the run with a message telling the owner to check whether the project is paused.
    *   `receipts`: for each row of `receipts.csv` in order, re-encode the photo with `sharp` (rotate by EXIF, JPEG quality 80, no resize), then start the timer, `fetch` `${url}/functions/v1/parse-receipt` with the user's access token, `apikey` header, body `{ imageBase64, mimeType: 'image/jpeg', categories, history }` from `receipt-inputs.json`; stop the timer when the body is read. Compare fields with `lib.matchReceipt`. On HTTP 429 record outcome `quota` and stop.
    *   `chat`: for each question in `questions.json`, compute its expected values from the account's expenses (`lib.expectedFor`, data read once per run through supabase-js), send `{ messages: [{ role: 'user', content: question.text }] }` to `chat-assistant`, time it the same way, check with `lib.checkChatAnswer`. On HTTP 429 record `quota` and stop.
    *   Write `benchmark/results/<YYYY-MM-DD>-<receipts|chat>-<NN>/run.json` (start and end time, git commit, fixture version, command, options, notes) and `calls.jsonl` (one line per call: item id, type for questions, `clientMs`, `httpStatus`, `diagnostics`, match results). Print n, median, max, outcome counts, tokens and estimated cost at the end.
    *   `report`: read the given run folders and `prices.json`, compute with `lib.summarize`, write `benchmark/results/report-<YYYY-MM-DD>.md`.
    *   Never write to the database. Never send a proposal confirmation.

#### 5. `benchmark/lib.js` (Create)

*   **Type / Scope**: Pure CommonJS functions, no I/O.
*   **Proposed Changes**:
    *   `percentile(sortedValues, p)`: nearest-rank method, documented in the report footer.
    *   `summarizeLatency(values)`: `{ n, median, max, p95 | null, p99 | null }`, with p95 only when n >= 100 and p99 only when n >= 500.
    *   `wilsonInterval(successes, n)`: 95% confidence interval for accuracy.
    *   `normalizeStoreName(name)`: lower-case, strip punctuation, remove suffixes `oy`, `oyj`, `ab`, `ky`, `tmi`, collapse spaces.
    *   `matchReceipt(response, truth, categoriesById)`: `{ total, date, store, categories: { correct, total } }`; total equal to the cent, date equal after parsing pp.kk.vvvv, missing date is wrong.
    *   `expectedFor(question, expenses, categories)`: for check type `sum` returns the category's (or all) total for the given month.
    *   `checkChatAnswer(question, response, expected)`: `sum` passes when the reply contains the expected amount written in Finnish format (`25 307,19` or with a regular space, with or without the euro sign) or rounded to whole euros; `chart` passes when `response.chart` is present; `proposal` passes when `proposedExpense` or `proposedBudget` (as named) is present.
    *   `costOf(calls, prices)`: tokens times the dated price per million tokens; cache writes priced as the provider specifies in `prices.json`.
    *   `summarize(runs, prices)`: groups by function and question type, and by day for the per-day spread; outcome counts; first-attempt success rate (`success`) and final success rate (`success` + `success_after_retry` + `fallback_reply` counted separately); `quota` calls excluded from error rates.

#### 6. `benchmark/lib.test.js` (Create)

*   **Type / Scope**: Jest unit tests (run by the root `npm test`).
*   **Proposed Changes**: percentile thresholds (p95 null at n = 99, present at n = 100; p99 null at n = 499); Wilson interval against a known value (45/50); store name normalisation cases ("K-Market Kamppi" vs "k market kamppi", "Alko Oy" vs "ALKO"); date matching including missing date; amount matching to the cent; Finnish amount detection in a reply (no-break space, regular space, comma decimals, whole euros); cost computation with cache reads and writes; `summarize` excludes `quota` and `warmup` calls.

#### 7. `benchmark/prices.json` (Create)

*   **Type / Scope**: Data file.
*   **Proposed Changes**: per model id: price per million input, output, cache-read and cache-write tokens, currency (USD) and `checkedOn` date. Initial entries: `claude-sonnet-5-5` ($2 input, $10 output, $0.10 cache read; cache write as listed by Anthropic on the check date) and the Gemini model(s) in use, with prices the owner copies from Google's price list on the same day.

#### 8. `benchmark/fixtures.example/` (Create: `receipts.csv`, `receipt-inputs.json`, `questions.json`, `FIXTURE_VERSION`)

*   **Type / Scope**: Committed example files with the exact formats and made-up values; no real receipts.
*   **Proposed Changes**: `receipts.csv` columns `id,file,total,date,store,item_categories` (item categories as a `|`-separated list of category names in line order, may be empty); `receipt-inputs.json` with `{ categories: [{ id, name }], history: [...] }` in the shape `src/lib/receipt-scan.ts` sends; `questions.json` with `[{ id, type: lookup|multi_tool|chart|proposal, text, checks: [...] }]`; `FIXTURE_VERSION` containing `1`. The owner copies the folder to `benchmark/fixtures/` and fills it. The default question set is 20 questions, 5 per type, so a daily run fits within the 60-message limit with room for the warm-up and a repeat of failed calls.

#### 9. `benchmark/README.md` (Create)

*   **Type / Scope**: Owner documentation.
*   **Proposed Changes**: setup (`npm install --prefix benchmark`, `BENCH_EMAIL`/`BENCH_PASSWORD`, seeding the test account with `scripts/seed-test-data.mjs`); how to freeze `receipt-inputs.json` from the test account once; the field matching rules; the checklist before each run (project active, Anthropic workspace spend limit set, no other scans on the test account that day); the baseline procedure (`GEMINI_MAX_ATTEMPTS=1`) and the after-fix procedure; how to read the report, including why p95/p99 may be blank; a short glossary for the demo (median in plain words, cold start, tool round).

#### 10. `benchmark/results/.gitkeep` (Create)

*   **Type / Scope**: Placeholder so the committed results folder exists.

#### 11. `.gitignore` (Modify)

*   **Proposed Changes**: add `benchmark/fixtures/` (photos and correct values). `benchmark/node_modules/` is already covered by the existing `node_modules/` rule.

#### 12. `CLAUDE.md` (Modify)

*   **Proposed Changes**: under Architecture, Edge Functions: every response of `parse-receipt` and `chat-assistant` carries a content-free `diagnostics` object, and its fields must never include user content; `chat-assistant` iterates the tool runner to sum usage. Under Build & test commands: `node benchmark/run.mjs receipts|chat|report`, its separate `benchmark/package.json`, and that fixtures are gitignored.

#### 13. `PROGRESS.md` (Modify)

*   **Proposed Changes**: a short entry for issue #69: what was added and the two function redeploys plus the `GEMINI_MAX_ATTEMPTS` / `GEMINI_FALLBACK_MODEL` secrets the owner sets by hand.

No file under `src/` changes: the app ignores the new response field. No migration and no change to `src/lib/database.types.ts` or `supabase/tests/rls.test.sql`.

### Verification Plan

*   **Compilation/Build**: `npm run typecheck` (the app is unchanged; confirms nothing in `src/` was touched by mistake). The edge functions are Deno files outside `tsc`; they are checked by deploying them and running the steps below.
*   **Unit Tests**: `npm test`, including the new `benchmark/lib.test.js`.
*   **Static Analysis & Linting**: `npm run lint` with zero warnings, including `benchmark/*.js` and `benchmark/*.mjs`.
*   **Manual checks after deploying the functions** (owner, test account):
    *   Scan one receipt in the app and ask Kari one question: both work as before.
    *   In browser developer tools (web build), the responses contain `diagnostics` with `calls`, token counts and an outcome, and no message text, amounts or store names.
    *   A multi-tool question shows more than one entry in `calls`, and its summed input tokens are larger than the last entry's alone.
    *   The Supabase log for the same calls shows one JSON line each, with the same `requestId`.
    *   With `GEMINI_MAX_ATTEMPTS=1`, a forced failure (for example a temporarily invalid `GEMINI_MODEL`) returns `upstream_error` and the request uses one scan from the quota.
*   **E2E/Integration**: a pilot run, `node benchmark/run.mjs receipts --limit 5` and `node benchmark/run.mjs chat --limit 8`, then `node benchmark/run.mjs report` on those runs: the run folders contain only ids, numbers and true/false values; the report shows n, median and max, and leaves p95/p99 blank.

--------------------------------------------------------------------------------

<!-- Provenance: Indicates initial structural drafting via EGM. -->

*Drafted with EGM*

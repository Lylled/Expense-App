# Measuring the AI features: latency, errors, cost and accuracy

*   **Author:** Lyydi
*   **Status:** Accepted (2026-12-17)
*   **Date:** 2026-12-16 (revised 2026-12-17 after the EGM review)
*   **Predecessor:** [concepts_brief.md](../egm/concepts_brief.md)
*   **Review:** [consolidated_review_report.md](../egm/consolidated_review_report.md), then an EGM Lite review of the revision on 2026-12-17 (five fixes: response date format, retry waits in the first-attempt latency, accuracy denominator, rollout days, sanity-day check)
*   **Tracking issue:** [Lylled/Expense-App#69](https://github.com/Lylled/Expense-App/issues/69)

--------------------------------------------------------------------------------

## Overview

Menoluotsi has two features that call an external AI model. **Receipt reading** (`supabase/functions/parse-receipt`) sends a photo to Gemini and fills in an expense form. **Kari**, the assistant (`supabase/functions/chat-assistant`), answers questions about the user's spending with Claude Sonnet 5.5, looking up data through a tool loop of up to 8 model calls per question.

Nothing measures how fast these features are, how often they fail, what they cost or how accurately receipts are read. This design adds that measurement in a form that works with no real users: a benchmark the owner runs on demand against a test account, using the owner's own receipt photos and a fixed set of questions with known answers. Each run writes one **run folder**; a **report** summarises any set of run folders. The run folders are the record that survives to the company demo day.

Terms used throughout:

*   **Request**: one HTTP exchange between the benchmark script (or the app) and an edge function.
*   **Model call**: one call from an edge function to an AI API. A receipt request makes one model call per Gemini attempt; a Kari request makes one model call per tool round. The `calls` list in the diagnostics holds the model calls of one request.

## The Problem

The owner will present the app at a company demo day and wants to say, with evidence, how the AI features perform. Today that is not possible, for four reasons:

1.  **No numbers exist.** The only data is Supabase's own request log, which records each request's duration and HTTP status. The free plan keeps those logs for a short retention period, so nothing from the logs will still be there on demo day. Separately, one log query can cover at most 24 hours.
2.  **Some numbers the code could report today would be wrong.** Kari's code waits for the tool loop to finish and keeps only the last model reply (`chat-assistant/index.ts:410`). That reply's token count covers only the last of up to 8 model calls, so any cost figure built on it would be too low, most of all for the questions that cost the most. Some of Kari's failures are also returned as HTTP 200 with a fallback sentence (`index.ts:431-444`), so a log-based error rate misses them.
3.  **A reliability problem is already visible but unmeasured.** On 2026-12-16, 3 of 7 receipt scans failed because Gemini answered "503, model is experiencing high demand" (see Additional Resources). `parse-receipt` does not retry, so the user waited 3.5-5.5 seconds and got an error. Each failed scan also used up one of the user's 50 daily scans, because the counter is increased before Gemini is called (`parse-receipt/index.ts:225-237`).
4.  **There are no users to measure.** Any number has to come from a run the owner controls. That run must be repeatable, or a later comparison cannot tell whether a change in the numbers came from a code fix, a different model version behind the same alias, different photos or the time of day.

The solution is a benchmark script plus small changes inside the two edge functions so that each response reports its own timings, token usage, attempts, model version and outcome. The first fix (retrying Gemini overload errors) ships in the same work, and its effect is measured inside each request (see Goal 8).

## Goals

1.  **Latency with one headline number per feature.** For receipts: time from sending the request to receiving the parsed result. For Kari: time from sending the question to receiving the answer. Each run also reports a three-part breakdown: model time (`modelMs`; for Kari this includes tool execution), the rest of the function (`totalMs - modelMs`), and network plus gateway (`clientMs - totalMs`, where `clientMs` is the script's own measurement). The headline does not include picking the photo, uploading it over a phone connection or drawing the form in the app; the benchmark runs on the owner's computer and network, and the demo states this in words. Kari is reported separately per question type (lookup, multi-tool, chart, proposal).
2.  **Summary statistics with their sample size.** Every latency summary shows n (number of requests), the median and the maximum. p95 is shown only when n >= 100. p99 is shown only when n >= 500.
3.  **Error rate by cause.** Each request ends in exactly one outcome from the list in Part 1 (`success`, `success_after_retry`, `upstream_overloaded`, `upstream_error`, `timeout`, `invalid_output`, `fallback_reply`, `quota`, `validation`, `auth`, `internal`, plus the client-side `no_diagnostics` and `client_network_error`). The rates are defined in Part 3. The function's own daily-quota response (HTTP 429, outcome `quota`) is counted but kept out of the model error rate.
4.  **Accurate token counts and cost.** Kari's tokens are summed over every model call in the tool loop, including cache reads and cache writes. Cost is computed when the report is made, from the stored token counts and a dated price table, not stored as a fixed number.
5.  **Receipt field accuracy against known answers.** For each of up to 48 distinct receipts: total amount, date and store name compared with hand-written correct values using the rules in Part 2; per-item category reported as an indicative figure. Accuracy is computed per run over the receipts whose request succeeded, never pooled across runs, and shown with a 95% confidence interval; failed requests count in the error rates, not in accuracy.
6.  **Kari correctness on structured checks.** For each fixed question: did the answer contain the expected number computed from the test account's data, and did it include a chart or proposal card when one was expected.
7.  **Repeatability.** Every run records the git commit, the model version each API reported, the date and time, and a fixture-set version. Inputs that affect results (the encoded photos, the category list and history sent with each scan, the test account's data) are frozen.
8.  **Evidence for the first fix, measured inside each request.** With retries on, each receipt request records every Gemini attempt. The first attempt is what the code without retries would have done for that same request, under the same Gemini load, with one difference: attempt 1 has the 20-second budget, not today's 60-second timeout. The report compares "first attempt only" with "after retries" over the same requests. One day with retries off (a full receipts run) is a functional check: every response has `maxAttempts` 1 and one `calls` entry, and its outcome follows the same mapping as the derived "first attempt only" outcome. It is not a statistical comparison, because one day under one day's load cannot confirm or refute the derived figure.

## Non-Goals

*   **No database table for metrics.** Results live only in run folders (decided in the brief, 2026-12-16). No migration, no RLS changes, no new write path from the app.
*   **No metrics from real use.** The app itself records nothing new. Measuring real users (for example how often they correct a scanned field, or accept Kari's proposals) waits until there are real users.
*   **No general app performance measurement.** App startup time, screen load times, database query durations and web Core Web Vitals are out of scope. If a web number is wanted for the demo, one Lighthouse run by hand is enough.
*   **No code path that bypasses the daily usage limits.** The benchmark works within the existing limits.
*   **No storing of content.** No diagnostics object or run folder contains message text, receipt amounts, dates or store names. Receipt photos and their correct answers stay outside the git repository.
*   **No AI judge for Kari's free-text answers.** Only the structured checks in Goal 6 are made; the quality of the wording is not scored.
*   **No fixes beyond the Gemini retry in this design.** Other improvements (smaller photo uploads, smaller `get_expenses` results, a Kari time limit, prompt caching changes, streaming, a Gemini fallback model) are chosen later from what the numbers show, each as its own change.

## Open Questions

*   **Benchmark budget**: sized from the pilot run's summed token usage (see "Cost control").
*   **Latency targets per question type**: set after the pilot, from its median and maximum per type. The targets floated in the brainstorm (Kari median under 5 s, receipt median under 4 s) are not adopted until then.
*   **Claude Sonnet 5.5 cache-read price**: the price noted while drafting ($0.10 per million tokens against $2 input, 5%) disagrees with the code comment at `chat-assistant/index.ts:137` ("about 10% of the normal input price"). The owner checks Anthropic's price page when filling `prices.json`.

## Decisions

Decided by the author on 2026-12-16/17. Items marked *(review)* were changed on 2026-12-17 following the EGM review; the earlier choice is kept as an Alternative.

*   **Diagnostics transport**: a `diagnostics` field in every JSON response of both functions (success and error), plus the same object as one log line. Not response headers, not logs only.
*   **Daily limits**: one benchmark pass per feature per day on one test account. No limit is raised, no extra accounts are created, and the quota is unchanged for failed scans: every accepted request uses one scan, also when all attempts fail; retries inside one request do not use more. The receipt fixture set has at most 48 receipts: the warm-up uses no scan, so 50 would fit, but two scans are left spare so that one manual or accidental scan on the test account that day does not push the last receipt into `quota`.
*   **Gemini retry**: same model, at most 3 attempts within a 20-second budget. Details in Part 1. *(review: the fallback model on the last attempt was removed, see Alternative G.)*
*   **Before/after evidence**: compared inside each request (Goal 8), plus one sanity day with retries off. *(review: replaces several baseline days followed by several after-fix days, see Alternative L.)*
*   **Image re-encoding**: done once when the fixtures are frozen, with `sharp`, which is a dependency of a separate `benchmark/package.json` so CI does not install it. *(review: previously re-encoded on every run.)*
*   **Committed results**: per-request `calls.jsonl` files and reports are both committed (they hold no content). The brief's "aggregated results only" was changed because a run made on one day cannot be repeated later under the same conditions.
*   **Latency headline**: time from sending the request to receiving the response, not from picking the photo; the demo states the difference in words.

## Critical User Journeys (CUJs)

### CUJ 1: Owner runs the daily receipt benchmark

*   **Given**: the fixtures folder holds up to 48 encoded receipt photos, a CSV of their correct values and a frozen copy of the category list and history; the test account has not scanned today; the Supabase project is active.
*   **When**: the owner runs `node benchmark/run.mjs receipts`.
*   **Then**: the script first sends one warm-up request that fails validation and uses no quota. It then sends each photo once to `parse-receipt` as the test user, measures each request, reads the `diagnostics` field, compares the parsed fields with the CSV, and writes a new run folder under `benchmark/results/` with one line per request and a run header. No photo content, amount, date or store name is written. If a response has outcome `quota`, the script records that request, sends no more, and marks the run as stopped by quota.

### CUJ 2: Owner runs the daily Kari benchmark

*   **Given**: the test account holds the seeded expense data; the question file lists each question with its type and its checks.
*   **When**: the owner runs `node benchmark/run.mjs chat`.
*   **Then**: after the same kind of warm-up, each question is sent as a new single-message conversation. The script records timing and `diagnostics`, computes the expected numbers from the test account's own data at run time, checks the answer and any chart or proposal card, and writes a run folder. It never confirms a proposal card, so the test account's data does not change.

### CUJ 3: Owner writes the report

*   **Given**: run folders from several days.
*   **When**: the owner runs `node benchmark/run.mjs report <run folder names...>`.
*   **Then**: the script writes a Markdown report with the figures defined in Part 3: per feature (and per question type for Kari) n, median, max, p95/p99 when n allows, outcome counts, rates, token totals and cost; for receipts the "first attempt only" versus "after retries" comparison and accuracy per run with confidence intervals.

## Technical Plan (Architecture)

### Components

```text
 owner's computer                       Supabase (production project)
 ┌──────────────────────────────┐       ┌──────────────────────────────────────┐
 │ benchmark/run.mjs            │ HTTPS │ parse-receipt  ──► Gemini            │
 │  freeze|receipts|chat|report │──────►│   (same-model retry, 20 s budget)    │
 │                              │◄──────│ chat-assistant ──► Claude            │
 │  reads  benchmark/fixtures   │ JSON  │   (tool loop, summed usage)          │
 │  (gitignored)                │ with  │                                      │
 │  writes benchmark/results    │ diag- │ each JSON response: diagnostics      │
 │  (committed, no content)     │nostics│ each request: one console.log line   │
 └──────────────────────────────┘       └──────────────────────────────────────┘
          │ test user's own session (anon key + password sign-in, RLS applies)
          ▼
   reads the test account's expenses to compute Kari's expected answers
```

There is no new server component and no database change. The work has three parts.

### Part 1: Diagnostics in both edge functions

Each function builds one `diagnostics` object while it handles a request and attaches it to every JSON response it returns, including errors. The CORS preflight (204) and the 405 "Method not allowed" responses are plain responses without a body to extend and carry no diagnostics. The object holds only numbers, identifiers and short fixed words. Shape, version 1:

```text
diagnostics = {
  v: 1,
  requestId:   random UUID created at the start of the request,
  fn:          "parse-receipt" | "chat-assistant",
  outcome:     success | success_after_retry | upstream_overloaded |
               upstream_error | timeout | invalid_output | fallback_reply |
               quota | validation | auth | internal,
  httpStatus:  status code of this response (unchanged from today),
  coldStart:   true on the first request this function instance handles,
  totalMs:     time from the start of the handler to the response,
  modelMs:     parse-receipt: sum of Gemini call times;
               chat-assistant: sum of tool-round times (model plus tools),
  maxAttempts: parse-receipt only: the attempt limit in effect,
  waitMs:      parse-receipt only: total time spent waiting between attempts,
  calls: [     one entry per model call
    { model, ms, status (parse-receipt) | stopReason (chat-assistant),
      tokens: { input, output, cacheRead, cacheWrite } | null }
  ]
}
```

The same object is written once per request with `console.log` as a JSON line, so it can be cross-checked against Supabase's request log while that log is still kept. Neither the response field nor the log line contains message text, receipt contents, amounts, dates, store names or user ids. Building or logging the object never changes the answer or status a user gets: any error while building it is caught and the response carries `diagnostics: null`.

**`parse-receipt` changes**

*   The single Gemini call becomes a loop of at most `GEMINI_MAX_ATTEMPTS` attempts (a function secret, 1 to 3, default 3; setting it to 1 turns retries off without a redeploy). All attempts use the same model.
*   Retried: Gemini HTTP 500 and 503, and connection failures other than the time budget running out. Not retried: Gemini HTTP 429 (it can mean the project's own Gemini quota is used up, and retrying within seconds would only spend the budget), other HTTP errors, and empty or unparsable output.
*   The 20-second budget starts just before the first attempt, after authentication, request validation and the quota count. It replaces today's fixed 60-second Gemini timeout. An attempt starts only when the time left is at least the wait before it plus 3 seconds; each attempt's timeout is the time left.
*   Each attempt's model version and token counts (discarded today) go into `calls`.
*   The daily counter is still increased once per accepted request, before the first attempt. Retries do not increase it.
*   Request validation stays ahead of the counter, so a request that fails validation uses no quota. The benchmark's warm-up depends on this; a code comment says so.

**`chat-assistant` changes**

*   Instead of awaiting the tool runner (which returns only the last model reply), the function loops over the runner with `for await`. Each yielded reply adds one entry to `calls` with its time, `stop_reason` and full usage, including cache reads and cache writes. Tools run inside the runner between two yields, so each entry's `ms` includes the tool execution that preceded it; the design does not separate the two. The final reply is the last item of the loop, so the answer shown to the user does not change.
*   When the final reply has no text and the fallback sentence is returned, the outcome is `fallback_reply`; the HTTP status stays 200.
*   The Anthropic SDK retries some failed calls internally (default 2 retries) and does not report how many times. The function writes `maxRetries: 2` out so a future SDK default change does not alter behaviour. A round that needed internal retries shows up as a long `ms`.
*   The SDK's default request timeout is 600 seconds and Kari has no total time limit. A request that runs past the platform's wall-clock limit is ended by the platform without a JSON body; the script records it as `no_diagnostics`. A time limit for Kari is a possible later fix, not part of this design.

### Part 2: The benchmark script

One Node script, `benchmark/run.mjs`, following the pattern of `scripts/seed-test-data.mjs`: it reads the Supabase URL and anon key from `.env.local`, signs in as the test account with `BENCH_EMAIL` and `BENCH_PASSWORD` from the process environment, and calls the deployed functions over HTTPS with that user's token, so the same server-side RLS, quota and function code apply as for the app.

*   **Freezing the fixtures, once per measurement campaign.**
    *   The test account is seeded once with `scripts/seed-test-data.mjs`, and the seed date is recorded in `FIXTURE_VERSION`. Re-seeding mid-campaign changes the data and starts a new campaign.
    *   The category list and history are captured from a real scan: in the web build, signed in as the test account, the owner scans any receipt and copies the `categories` and `history` fields of the request body from the browser's developer tools into `receipt-inputs.json`. This captures exactly what the app sends (flattened category labels, archived categories left out, up to 150 deduplicated history entries).
    *   `node benchmark/run.mjs freeze` re-encodes each original photo once, approximately as the native app does (EXIF rotation applied, JPEG quality 80, no resize), and writes the encoded files and the encoder version. Runs send these stored bytes, so request sizes stay the same between runs.
*   **Expected answers for Kari are computed at run time** from the test account's own expenses, read through supabase-js with the user's session, so they are the same rows Kari's `get_expenses` can read. The check format and rules are in the Detailed Implementation Plan (items 5 and 8). Questions name an absolute month in their text and use only categories without subcategories (or all categories), because `get_expenses` filters on the exact category and a parent-plus-children sum would have two defensible answers.
*   **Order and pacing.** Requests are sent one at a time, never in parallel. Before a run the script sends one warm-up request that fails validation (for receipts a body without `imageBase64`, for Kari `{ messages: [] }`). It reaches the function through the gateway, starts the instance and uses no quota or tokens. Any outcome other than `validation` stops the run; a failed sign-in, a connection failure or HTTP 526/503 from Supabase stops it with a message to check whether the project is paused.
*   **Responses without diagnostics.** When the response body is not JSON, has no valid `diagnostics`, or carries `diagnostics: null`, the script assigns `no_diagnostics`; when the request fails on the client side (network error), `client_network_error`. Both count in the model error rate.
*   **Pure logic in a separate module.** Statistics, matching rules and cost computation live in `benchmark/lib.js` as plain CommonJS functions, covered by Jest tests in `benchmark/lib.test.js`. The root Jest configuration already picks this file up (`package.json` sets only `testPathIgnorePatterns`).

**Receipt field matching rules (fixed before the first run)**

*   Total: equal to the cent after parsing both as numbers; a missing total is wrong.
*   Date: equal as calendar dates after converting the response's `pp.kk.vvvv` date; a missing or unconvertible date is wrong. The comparison uses the function's response, not the app screen, which fills a missing date with today.
*   Store name: equal after lower-casing, replacing every punctuation character with a space, removing a final `oy`, `oyj`, `ab`, `ky` or `tmi` word, and collapsing spaces.
*   Category: per line item, by position, up to the shorter of the two item lists; extra or missing items count as wrong; the denominator is the number of items in the correct values. Reported as indicative only.

### Part 3: Run folders and the report

```text
benchmark/
  fixtures/            gitignored: photos/, encoded/, receipts.csv,
                       receipt-inputs.json, questions.json, FIXTURE_VERSION
  results/             committed
    2026-12-18-receipts-01/
      run.json         date and time, git commit, fixture version, command,
                       options, stoppedBy, notes
      calls.jsonl      one line per request: receipt or question id, client ms,
                       HTTP status, outcome, diagnostics, match results (true/false)
    report-2026-12-28-01.md
```

The `report` command reads the named run folders and writes a Markdown report. Its figures:

*   **Latency**: n, median, max, p95 (n >= 100), p99 (n >= 500), per feature and, for Kari, per question type; the three-part breakdown of Goal 1 (median of each part; for receipts the function part includes reading the request body, so part of the upload time can land there rather than in the network part); the number of cold-start requests.
*   **Rates** over all requests except the warm-up, with `quota`, `validation` and `auth` left out of the denominator:
    *   final success rate = (`success` + `success_after_retry`) / denominator; `fallback_reply` is not a success;
    *   model error rate = (`upstream_overloaded` + `upstream_error` + `timeout` + `invalid_output` + `fallback_reply` + `no_diagnostics` + `client_network_error`) / denominator;
    *   `internal` is listed separately (configuration or quota-counter failures, not model failures).
*   **First attempt only versus after retries (receipts)**: for each request, the "first attempt only" outcome is the final outcome when there was one attempt, otherwise derived from the first attempt's status; its latency is `calls[0].ms + (totalMs - modelMs - waitMs)`, which removes the later attempts and the waits between them. Both sides of the comparison use the server-side `totalMs`, so network time does not differ between them. The report shows success rate and latency both ways over the same requests. Sanity-day runs (`maxAttempts` 1) are listed separately with the result of the functional check in Goal 8.
*   **Kari answer completeness**: the number of requests whose final `stopReason` is not `end_turn` (cut off at the token limit or at the round limit).
*   **Accuracy (receipts)**: per run, over requests with outcome `success` or `success_after_retry` only; n is that count, shown next to the number of receipts sent; with a 95% Wilson interval; across runs only the lowest and highest per-run value (stability), never a pooled figure.
*   **Per-day spread**: the lowest and highest per-run median.
*   **Tokens and cost**: totals per feature and question type, costed from `benchmark/prices.json`.
*   **Warnings**: runs whose reported model versions differ (an alias can move), and models with no price.

Run folders contain no receipt values, amounts, store names or message text, so they can be committed; the photos and correct values never leave the gitignored folder. The free-text `notes` option is for the owner's remarks about the run and must not contain such content.

### Cost control

The script calls the deployed function, which uses the project's own Anthropic key, so the benchmark has no separate key. Instead:

*   The owner sets a monthly spend limit on the Anthropic workspace in the Anthropic Console before the first run. It caps Claude spend only, not Gemini spend.
*   The first chat run is a pilot of 2 questions per type (`chat --limit 2`). Its report gives the real cost per question type, and the total budget is decided from that.
*   Every run prints its own token totals and estimated cost at the end.

### Rollout order

Each day below uses the test account's daily quota on its own, so the steps do not share a day.

1.  **Day 0: deploy and check.** Tag the previous versions in git, then deploy both changed functions (pasted into the Supabase dashboard). The app ignores the new `diagnostics` field, so it needs no change and no release. Run the manual checks in the Verification Plan, the invalid-model check at a low-traffic time. Afterwards delete the temporary `GEMINI_MODEL` secret (the function then uses its built-in default model) and set the `GEMINI_MAX_ATTEMPTS` secret to 1.
2.  **Day 1: freeze and pilot.** Freeze the fixtures, run the pilot (`receipts --limit 5`, `chat --limit 2`) and its report, and decide the Claude budget from it.
3.  **Day 2: sanity day.** A full `receipts` run with `GEMINI_MAX_ATTEMPTS=1`. A full `chat` run can start the same day, as Kari is not affected by the retry.
4.  **Day 3 onwards.** Delete the secret (default 3 attempts) and run the benchmark on further days until the wanted n is reached (about 3 receipt days for n >= 100), then write the report.

Rollback for each function is pasting the previous version back into the dashboard. `GEMINI_MAX_ATTEMPTS=1` turns retries off without a redeploy.

## Alternatives Considered

The decisions below were made by the author during the brainstorm and drafting; the reasons are recorded in the [brief](../egm/concepts_brief.md) and in the review reports.

### Alternative A: Supabase request logs as the source of server latency

*   **Pros**: Already recorded for every request (`execution_time_ms`, HTTP status); no code change.
*   **Cons**: Short retention and a 24-hour query window, so nothing would remain on demo day. The logs record HTTP 200 for Kari's fallback replies and hold no token counts, model versions or attempts.
*   **Reason not chosen**: the numbers would not survive until demo day and would misreport some failures as successes. Kept as a cross-check through the diagnostics log line.

### Alternative B: A database table for metrics

*   **Pros**: Would also capture real use later; numbers queryable with SQL.
*   **Cons**: Needs a migration, hand edits to `database.types.ts`, RLS tests, a retention rule and care that a failed write never breaks a response. If the app wrote rows directly, RLS would limit who owns a row but not how many rows are written.
*   **Reason not chosen**: with no real users, the benchmark script already sees every number, so the table's cost buys nothing yet. To be reconsidered when there are real users.

### Alternative C: Diagnostics in response headers

*   **Pros**: The response body stays unchanged; `Server-Timing` is a standard that browser developer tools display.
*   **Cons**: The web build can read the headers only if `Access-Control-Expose-Headers` is added; header size and character limits restrict content; it is unverified whether Supabase's edge gateway passes custom headers through unchanged.
*   **Reason not chosen**: the gateway behaviour is an unverified risk, and the JSON field works the same way for the app, the web build and the script.

### Alternative D: Diagnostics only in a log line, fetched by the script

*   **Pros**: Responses do not change at all.
*   **Cons**: The script would need a Supabase management token, which can do far more than the test account (including deleting the project); logs must be fetched within 24 hours and may arrive late; the log format is internal to Supabase.
*   **Reason not chosen**: too much privilege for a measurement script and too easy to lose data.

### Alternative E: Reading Kari's tokens from the awaited tool runner

*   **Pros**: No change to how `chat-assistant` calls Claude.
*   **Cons**: In SDK 1.16.0, awaiting the runner returns only the last model reply, whose usage covers only the last of up to 8 calls.
*   **Reason not chosen**: the cost figures would be too low, most of all for the most expensive questions.

### Alternative F: Several test accounts

*   **Pros**: More requests per day.
*   **Cons**: Several accounts have different category ids, need manual creation and confirmation, and their data can drift apart.
*   **Reason not chosen**: one account over several days gives comparable data, and there is no deadline.

### Alternative F2: Temporarily raised daily limits

*   **Pros**: A whole measurement could run in one day.
*   **Cons**: Raising the limits through the function settings affects every user, the script cannot check that the limits were restored, and a forgotten restore leaves the cost limit (the daily quotas added in migration 018) off. A "benchmark mode" in the function code would be a permanent production bypass.
*   **Reason not chosen**: production limits are never touched.

### Alternative G: A fallback Gemini model on the last attempt

*   **Pros**: Gemini's overload error names the specific model, so a different model might succeed during a spike where the same model fails again.
*   **Cons**: With overload errors taking 3.5-5.5 seconds, two failed attempts and their waits use 10-15 seconds of the 20-second budget, leaving the fallback attempt about 5 seconds for a full vision call. Receipts read by the fallback model mix two models into the accuracy figures. Choosing the model needs its own benchmarking days.
*   **Reason not chosen**: added only if the runs after this change show same-model retries still failing (see Future Improvements). Chosen during drafting and removed after the review.

### Alternative H: A single short retry

*   **Pros**: Shorter worst-case wait.
*   **Cons**: One retry after about 1 second often lands in the same spike.
*   **Reason not chosen**: up to 3 attempts within 20 seconds still shortens today's 60-second worst case; the numbers will show whether fewer attempts are enough.

### Alternative I: Giving the quota back when a scan fails

*   **Pros**: A user does not lose scans during a Gemini outage.
*   **Cons**: Refunding through a new database function: edge functions use the user's own token, so the user could call that function directly and reset their own counter; preventing that needs the service-role key or a one-time receipt mechanism, plus a migration. Counting only after the Gemini call: no migration, but a burst of parallel requests can pass the check before any count is stored.
*   **Reason not chosen**: both weaken the daily cost limit. The benchmark will show how often scans still fail after the retry; if lost quota is a real problem, counting after the call is the cheapest change.

### Alternative J: A separate Anthropic API key for the benchmark

*   **Pros**: Benchmark spending isolated and capped.
*   **Cons**: The script calls the deployed function, which uses the project's own key; a separate key would require changing the function's settings for every run.
*   **Reason not chosen**: replaced by a workspace spend limit and a pilot run that sizes the budget (see Risks for the limit's effect on production).

### Alternative K: Reporting p50/p95/p99 for every run

*   **Pros**: Familiar figures.
*   **Cons**: With 50-150 requests, p99 is the slowest single request and p95 rests on two or three values.
*   **Reason not chosen**: p95 is shown from n >= 100 and p99 from n >= 500.

### Alternative K2: An AI judge for Kari's answers

*   **Pros**: A score for answer wording.
*   **Cons**: Adds cost, and its scores vary between runs and would need their own validation.
*   **Reason not chosen**: Kari is checked only on structured facts (expected numbers, chart, proposal card).

### Alternative L: Separate baseline days followed by after-fix days

*   **Pros**: Two plainly separate sets of runs are easy to explain.
*   **Cons**: Gemini's overload rate varies by time of day and by day, so a quiet week after the fix would look like a successful fix. The baseline would also run under the new 20-second budget, not today's 60 seconds, so it would not be today's behaviour. It costs several extra quota days.
*   **Reason not chosen**: the comparison inside each request (Goal 8) measures both cases under the same load. Chosen during drafting and replaced after the review; one sanity day remains.

### Alternative M: Instrumenting general app performance and real-user behaviour now

*   **Pros**: More to show on demo day.
*   **Cons**: Touches many screens, adds a write path from the app, and the behaviour metrics would stay empty until there are users.
*   **Reason not chosen**: out of scope until there are users; separate issues later.

## Risks & Mitigations

*   **The Anthropic spend limit also caps production Kari.** If benchmark spending reaches it, Kari stops working for everyone, including on demo day. Mitigation: set the limit with headroom above the planned budget, stop benchmark runs at least a week before the demo, and check the Console usage the day before.
*   **The fixtures exist only in one gitignored folder.** Losing it ends the campaign, and earlier runs cannot be repeated. Mitigation: keep one copy outside the laptop.
*   **The project may be paused** (free plan, inactivity). The script stops with a message; the owner restores the project and reruns that day.
*   **A model alias may move during the campaign** (`gemini-flash-lite-latest`, `claude-sonnet-5-5`). The model version is recorded per model call and the report warns when it differs between runs.
*   **Sample size is limited by the daily quotas.** About 48 receipts and 20 questions a day: receipt p95 takes about 3 days, Kari p95 over all types about 5 days, and per-type p95 or any p99 is not realistic. The report shows only median and maximum where n is smaller.
*   **A failing receipt request now waits longer in the typical case.** Today a Gemini overload fails after 3.5-5.5 seconds; with retries it can take up to the 20-second budget before failing. The worst case (60 s today) gets shorter.
*   **The invalid-model check on day 0 breaks receipt reading for every user while it runs** (a few minutes). Mitigation: run it at a low-traffic time and delete the temporary `GEMINI_MODEL` secret immediately after.
*   **Diagnostics are visible to every app user** (for example in browser developer tools): model versions, token counts and timings of their own request. Accepted; it contains no secrets and no other user's data.

## Non-Functional Requirements

*   **Privacy**: The `diagnostics` object and every run folder contain no message text, receipt contents, amounts, dates, store names, user ids or email addresses. Receipt photos and their correct values stay in the gitignored `benchmark/fixtures/` folder. Test account credentials come from environment variables and are never written to results.
*   **No effect on the response when diagnostics fail**: see Part 1.
*   **Latency budget of the retry**: 20 seconds for the Gemini part of a receipt request, replacing today's 60-second timeout (see Risks for the typical case).
*   **Cost**: Benchmark runs are paced one request at a time and limited by the existing daily quotas (50 scans, 60 messages per day). The workspace spend limit caps Claude spend.
*   **Rollout and rollback**: see "Rollout order".

## Additional Resources

*   [concepts_brief.md](../egm/concepts_brief.md): the brainstorm brief and the independent reviews (EGM process) behind this design.
*   Supabase request log, 2026-12-16 (read-only query; the log itself is no longer kept): `parse-receipt` 7 requests, 3 failed with HTTP 502 after Gemini 503 in 3.5-5.5 s, successes took 5.7, 5.7, 5.8 and 12.1 s; `chat-assistant` 2 requests, 4.0 and 5.0 s.
*   [`@anthropic-ai/sdk` 1.16.0](https://www.npmjs.com/package/@anthropic-ai/sdk/v/1.16.0), file `src/lib/tools/BetaToolRunner.ts` in the published package: awaiting the runner resolves to the last message only; iterating yields one message per model call.

## Future Improvements

*   **Fixes chosen from the numbers**: resizing the receipt photo before upload, smaller or aggregated `get_expenses` results, a cache breakpoint after tool results, a total time limit for Kari, streaming Kari's answers (then also measuring time to first text).
*   **A fallback Gemini model on the last attempt**, if same-model retries still fail during overload (Alternative G).
*   **Counting a scan only after the Gemini call**, if lost quota during outages becomes a real problem.
*   **Separating Kari's tool time from model time**, by timing each tool's `run` function, if a fix needs that number.
*   **A metrics table written by the server**, once there are real users.
*   **General app performance and real-user behaviour metrics**, as separate issues.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

### Phases

| Phase | Items | Exit check |
| :--- | :--- | :--- |
| A. Edge functions | 1, 2 | Deployed; manual checks in the Verification Plan pass; temporary `GEMINI_MODEL` deleted and `GEMINI_MAX_ATTEMPTS` set to 1 (Rollout day 0) |
| B. Benchmark logic | 3, 5, 6, 7 | `npm test` and `npm run lint` pass |
| C. Script and fixtures | 4, 8, 9, 10, 11 | `freeze` and the pilot runs work; run folders hold no content |
| D. Documentation | 12, 13 | CLAUDE.md and PROGRESS.md updated |

### Target Files to Create/Modify

#### 1. `supabase/functions/parse-receipt/index.ts` (Modify)

*   **Type / Scope**: Deno edge function.
*   **Proposed Changes**:
    *   Top-of-file comment: document the optional secret `GEMINI_MAX_ATTEMPTS` (1-3, default 3) and the `diagnostics` field in every JSON response.
    *   Module level: `let warm = false`; constants `RETRY_WAITS_MS = [1000, 2000]`, `RETRY_JITTER = 0.3`, `GEMINI_BUDGET_MS = 20_000` (replaces `GEMINI_TIMEOUT_MS`), `MIN_ATTEMPT_MS = 3000`. `maxAttempts`: `const n = Number(Deno.env.get('GEMINI_MAX_ATTEMPTS'))`; `Number.isFinite(n) && n >= 1 ? Math.min(3, Math.floor(n)) : 3` when the secret is set, 3 when it is not (so an invalid value such as 0 falls back to the default; the README says retries are turned off with 1, not 0).
    *   Local helpers (no shared imports, by convention):
        *   `newDiagnostics(fn)`: returns `{ v: 1, requestId: crypto.randomUUID(), fn, coldStart: !warm, startedAt: performance.now(), calls: [] }`, then sets `warm = true`.
        *   `jsonResponse(body, status, d, outcome)`: inside `try`, fills `d.outcome`, `d.httpStatus = status`, `d.totalMs`, `d.modelMs` (sum of `calls[].ms`), `d.maxAttempts`, `d.waitMs` (sum of the waits actually slept, 0 for one attempt), removes `startedAt`, writes `console.log(JSON.stringify({ diagnostics: d }))`; on any error uses `null`. Then returns the response with `diagnostics` added to the body object.
    *   Call sites (12 `jsonResponse` calls; HTTP statuses unchanged):

        | Line | Case | Outcome |
        | :--- | :--- | :--- |
        | 193 | no auth header | `auth` |
        | 200 | missing configuration | `internal` |
        | 208 | `getUser` failed | `auth` |
        | 215 | body is not JSON | `validation` |
        | 220 | body fails validation | `validation` |
        | 230 | usage counter call failed | `internal` |
        | 233 | daily quota exceeded | `quota` |
        | 279 | Gemini request threw, last attempt | `timeout` if the error is a `TimeoutError` (budget used up), otherwise `upstream_error` |
        | 286 | Gemini HTTP error, last attempt | 503 or 429 -> `upstream_overloaded`, otherwise `upstream_error` |
        | 297 | no text in Gemini output | `invalid_output` |
        | 302 | parsed result | `success` (one attempt) or `success_after_retry` |
        | 304 | text is not valid JSON | `invalid_output` |

    *   Gemini call: `const budgetStart = performance.now()` just before the loop. For attempt `i` (0-based) while `i < maxAttempts`: before a retry, `wait = RETRY_WAITS_MS[i - 1] * (1 + Math.random() * RETRY_JITTER)`; if `budgetLeft < wait + MIN_ATTEMPT_MS`, stop. Fetch with `signal: AbortSignal.timeout(budgetLeft)`. Retry only on HTTP 500 or 503, or a thrown error that is not a `TimeoutError`. A loop that stops leaves the last attempt's result to the call-site mapping above.
    *   Per attempt push `{ model, ms, status, tokens }`: `model` = response `modelVersion`, or the requested model name when the response has none (HTTP errors, thrown requests); `status` = HTTP status, or 0 when the request threw; `tokens` from `usageMetadata` as `input = promptTokenCount - (cachedContentTokenCount ?? 0)`, `output = (candidatesTokenCount ?? 0) + (thoughtsTokenCount ?? 0)`, `cacheRead = cachedContentTokenCount ?? 0`, `cacheWrite = 0`; `null` when the attempt returned no usage.
    *   Keep the existing `console.error` lines; inside the loop each failed attempt logs its status and error body as today.
    *   Comment above the validation step: validation must stay ahead of the usage counter (the benchmark warm-up relies on it).

#### 2. `supabase/functions/chat-assistant/index.ts` (Modify)

*   **Type / Scope**: Deno edge function.
*   **Proposed Changes**:
    *   Top-of-file comment: document the `diagnostics` field.
    *   Same `warm` flag, `newDiagnostics` and `jsonResponse(body, status, d, outcome)` as in item 1 (copied, by convention), without `maxAttempts` and `waitMs`.
    *   Call sites (HTTP statuses unchanged):

        | Line | Case | Outcome |
        | :--- | :--- | :--- |
        | 177 | no auth header | `auth` |
        | 183 | missing configuration | `internal` |
        | 190 | body is not JSON | `validation` |
        | 193 | body fails validation | `validation` |
        | 203 | `getUser` failed | `auth` |
        | 216 | usage counter call failed | `internal` |
        | 219 | daily quota exceeded | `quota` |
        | 428 | Claude call failed | `APIConnectionTimeoutError` -> `timeout`; other `APIError` with status 429, 503 or 529 -> `upstream_overloaded`; other `APIError` (including `APIConnectionError`) -> `upstream_error`; any other error -> `internal` |
        | 437 | reply returned | `fallback_reply` when `replyText` is empty, otherwise `success` |

    *   `new Anthropic({ apiKey, maxRetries: 2 })`.
    *   Replace `finalMessage = await client.beta.messages.toolRunner({...})` with: create the runner with the same parameters; `let last = performance.now()`; `for await (const message of runner)`: `now = performance.now()`, push `{ model: message.model, ms: now - last, stopReason: message.stop_reason, tokens: { input: usage.input_tokens, output: usage.output_tokens, cacheRead: usage.cache_read_input_tokens ?? 0, cacheWrite: usage.cache_creation_input_tokens ?? 0 } }`, set `last = now` and `finalMessage = message`. The `try/catch` stays around the whole loop.
    *   Comment above the validation step, as in item 1.

#### 3. `benchmark/package.json` and `benchmark/package-lock.json` (Create)

*   **Type / Scope**: Separate npm package for the `freeze` command only; both files committed.
*   **Proposed Changes**: `"private": true`, `"name": "menoluotsi-benchmark"` (a name different from the root package, so Jest's module map does not report a collision), no `"type"` field (CommonJS default, so `lib.js` loads under Jest), dependency `sharp` pinned to the current minor version range (`~`) at implementation time. Setup: `npm install --prefix benchmark`. `run.mjs` loads `sharp` with a dynamic `import()` inside the `freeze` command only, so the other commands and CI lint work without `benchmark/node_modules`. `@supabase/supabase-js` resolves from the root `node_modules`.

#### 4. `benchmark/run.mjs` (Create)

*   **Type / Scope**: Node CLI script, run from the project root.
*   **Proposed Changes**:
    *   Commands: `freeze`, `receipts`, `chat`, `report <run folder names...>`. Options: `--limit <n>` (receipts: the first n rows; chat: the first n questions of each type, in file order), `--notes "<text>"` (stored in `run.json`).
    *   Setup (not for `freeze` and `report`): read `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` from `.env.local`, decoded as in `scripts/seed-test-data.mjs` (UTF-8 or UTF-16 with BOM, `KEY=value` lines); sign in with `BENCH_EMAIL` / `BENCH_PASSWORD` from the process environment. Read `FIXTURE_VERSION`. Get the git commit with `git rev-parse --short HEAD`.
    *   `freeze`: for each file in `fixtures/photos/`, `sharp(file).rotate().jpeg({ quality: 80 })` without resizing, written to `fixtures/encoded/<same name>.jpg`; append the `sharp` version and the date to `FIXTURE_VERSION`.
    *   Warm-up: one request that fails validation (receipts: `{ mimeType: 'image/jpeg', categories: [], history: [] }`; chat: `{ messages: [] }`), stored with `warmup: true`. Any outcome other than `validation` stops the run. A failed sign-in, a connection failure or HTTP 526/503 stops it with a message to check whether the project is paused.
    *   `receipts`: for each row of `receipts.csv` in order, read `fixtures/encoded/<file>`, start the timer, `fetch` `${url}/functions/v1/parse-receipt` with `Authorization: Bearer <access token>` and `apikey` headers, body `{ imageBase64, mimeType: 'image/jpeg', categories, history }` from `receipt-inputs.json`; stop the timer when the body has been read. Compare with `lib.matchReceipt`. When the outcome is `quota`, write that line, set `stoppedBy: 'quota'`, send no more; unsent rows are not written to `calls.jsonl`, and `run.json` records how many rows were sent.
    *   `chat`: read the account's categories and the expenses of the months named in `questions.json` through supabase-js, filtered by `expense_date` per month and paged in blocks of 1000 rows so the PostgREST row limit cannot cut the data short; check that every category named in `questions.json` resolves (see `lib.expectedFor`) before sending anything. For each question send `{ messages: [{ role: 'user', content: question.text }] }` to `chat-assistant`, time it the same way, check with `lib.checkChatAnswer`. Same quota handling.
    *   Outcome per line: `diagnostics.outcome` when the body is JSON with a `diagnostics` object; `no_diagnostics` otherwise (including `diagnostics: null` and non-JSON bodies); `client_network_error` when `fetch` throws.
    *   Write `benchmark/results/<YYYY-MM-DD>-<receipts|chat>-<NN>/` (local date; `NN` is the next free two-digit number for that date and command, from 01) with `run.json` (start and end time, git commit, fixture version, command, options, `stoppedBy`, notes) and `calls.jsonl` (one line per request: item id, question type for chat, `warmup`, `clientMs`, `httpStatus`, `outcome`, `diagnostics`, match results). Print n, median, max, outcome counts, tokens and estimated cost at the end.
    *   `report`: read the named run folders and `prices.json`, compute with `lib.summarize`, write `benchmark/results/report-<YYYY-MM-DD>-<NN>.md` (same numbering).
    *   Never write to the database. Never send a proposal confirmation.

#### 5. `benchmark/lib.js` (Create)

*   **Type / Scope**: Pure CommonJS functions, no I/O.
*   **Proposed Changes**:
    *   `percentile(sortedValues, p)`: nearest-rank (`sortedValues[Math.ceil(p / 100 * n) - 1]`); the median is `percentile(values, 50)`. Documented in the report footer.
    *   `summarizeLatency(values)`: `{ n, median, max, p95 | null, p99 | null }`.
    *   `wilsonInterval(successes, n)`: 95% interval, z = 1.96.
    *   `normalizeStoreName(name)`: per the rule in Part 2.
    *   `matchReceipt(response, truth, labelsById)`: `{ total, date, store, categories: { correct, total } }` per the rules in Part 2. The response date is `pp.kk.vvvv` (the format `parse-receipt` asks Gemini for, `index.ts:55`) and is converted with a copy of `parseFinnishDate` from `src/lib/expenses.ts` before comparison; a date that does not convert is wrong. The CSV date is ISO `YYYY-MM-DD`. `labelsById` maps a category id from `receipt-inputs.json` to its `label`, compared with the CSV's labels.
    *   `expectedFor(check, expenses, categories)`: for `kind: 'sum'`, `category` is matched case-insensitively to the name of exactly one non-archived category without subcategories (otherwise it throws, and the script stops before sending); returns the sum of `amount` over expenses with `expense_date` in `month` (`YYYY-MM`) and, when `category` is not null, that exact `category_id`; rounded to the cent.
    *   `checkChatAnswer(question, response, expected)`: every check must pass.
        *   `sum`: the reply contains the expected amount as a number not adjacent to other digits, either with two decimals and a decimal comma, or rounded to whole euros; thousands grouped with U+0020, U+00A0 or U+202F, or not grouped. Examples for 25307.19: `25 307,19`, `25307,19`, `25 307`.
        *   `chart`: `response.chart != null`.
        *   `proposal`: `proposal: 'expense'` -> `response.proposedExpense != null`; `proposal: 'budget'` -> `response.proposedBudget != null`.
    *   `priceFor(model, prices)`: the longest key in `prices` that is a prefix of `model`; `null` when none.
    *   `costOf(calls, prices)`: per call, each token count times its price per million tokens; `null` with a warning when a model has no price; `null` token entries count as zero.
    *   `withoutRetry(diagnostics)`: the "first attempt only" outcome and latency defined in Part 3.
    *   `summarize(runs, prices)`: returns the report figures of Part 3, grouped by function, question type (chat), and `maxAttempts` (receipts).

#### 6. `benchmark/lib.test.js` (Create)

*   **Type / Scope**: Jest unit tests, run by the root `npm test`.
*   **Proposed Changes**: percentile thresholds (p95 null at n = 99, present at n = 100; p99 null at n = 499) and the even-n median; Wilson interval for 45/50 (about 0.786 to 0.957); store names ("K-Market Kamppi" equals "k market kamppi", "Alko Oy" equals "ALKO", "Oy Matkahuolto" keeps its leading "oy"); date matching with a `pp.kk.vvvv` response date, a missing date and an invalid date; total matching including a missing total; category alignment with differing item counts; `expectedFor` with a category, with `null`, and an error for a category that has subcategories; amount detection (U+00A0, U+202F, regular space, no grouping, whole euros, no match inside a longer number); `priceFor` prefix match and unknown model; `costOf` with cache reads, writes and `null` tokens; `withoutRetry` for one and several attempts, subtracting `waitMs`; accuracy counted only over `success` and `success_after_retry`; `summarize` leaves out `warmup`, keeps `quota`, `validation` and `auth` out of the rate denominators, counts `no_diagnostics` as a model error, and does not count `fallback_reply` as a success.

#### 7. `benchmark/prices.json` (Create)

*   **Type / Scope**: Data file.
*   **Proposed Changes**: `{ "<model id prefix>": { "inputPerMTok", "outputPerMTok", "cacheReadPerMTok", "cacheWritePerMTok", "currency": "USD", "checkedOn": "YYYY-MM-DD" } }`. Entries for `claude-sonnet-5-5` and the Gemini model reported by the first run, with prices the owner copies from Anthropic's and Google's price pages on the same day (see Open Questions for the cache-read price).

#### 8. `benchmark/fixtures.example/` (Create: `receipts.csv`, `receipt-inputs.json`, `questions.json`, `FIXTURE_VERSION`)

*   **Type / Scope**: Committed example files with the exact formats and made-up values; no real receipts.
*   **Proposed Changes**:
    *   `receipts.csv`: UTF-8, comma-separated, header `id,file,total,date,store,item_categories`; `id` is an opaque identifier (`r01` to `r48`) because it is written to the committed results, so it must not hint at the store or contents; `run.mjs` stops before sending if an id does not match `^r\d{2}$`; `total` with a decimal point; `date` as `YYYY-MM-DD`; fields containing a comma in double quotes; `item_categories` as a `|`-separated list of category labels exactly as in `receipt-inputs.json` (for example `KOTI › Ruoka`), in line order, may be empty. At most 48 rows (two scans of the daily 50 left spare, see Decisions).
    *   `receipt-inputs.json`: `{ "categories": [{ "id": "<uuid>", "label": "<flattened label>" }], "history": [{ "description": "<text>", "categoryId": "<uuid>" }] }`, the shape `src/lib/receipt-scan.ts` sends and `parse-receipt` validates.
    *   `questions.json`: `id` is opaque in the same way (`q01` to `q20`, checked against `^q\d{2}$`); `[{ "id", "type": "lookup" | "multi_tool" | "chart" | "proposal", "text", "checks": [ { "kind": "sum", "month": "YYYY-MM", "category": "<name>" | null } | { "kind": "chart" } | { "kind": "proposal", "proposal": "expense" | "budget" } ] }]`. One filled example of each check. Question texts name the month in words (for example "marraskuussa 2026").
    *   `FIXTURE_VERSION`: a first line with a number (`1`), then the seed date and the encoder line written by `freeze`.
    *   The owner copies the folder to `benchmark/fixtures/`, adds `photos/`, and fills it. The default question set is 20 questions, 5 per type, so a daily run plus the warm-up fits within the 60-message limit.

#### 9. `benchmark/README.md` (Create)

*   **Type / Scope**: Owner documentation.
*   **Proposed Changes**: setup (`npm install --prefix benchmark`, `BENCH_EMAIL`/`BENCH_PASSWORD`); freezing a campaign (seed once, capture `receipt-inputs.json` from the web build's developer tools, `freeze`); the matching rules and Kari check format; the checklist before each run (project active, Anthropic spend limit set with headroom, no other scans or Kari messages on the test account that day, no receipt content in `--notes`); the rollout days (deploy and checks, freeze and pilot, sanity day with `GEMINI_MAX_ATTEMPTS=1` as a functional check, normal days); how to read the report, including why p95/p99 may be blank and how "first attempt only" is derived; keeping a copy of the fixtures off the laptop; a short glossary for the demo (median in plain words, cold start, tool round).

#### 10. `benchmark/results/.gitkeep` (Create)

*   **Type / Scope**: Placeholder so the committed results folder exists.

#### 11. `.gitignore` (Modify)

*   **Proposed Changes**: add `benchmark/fixtures/`. `benchmark/node_modules/` is already covered by the existing `node_modules/` rule.

#### 12. `CLAUDE.md` (Modify)

*   **Proposed Changes**: under Architecture, Edge Functions: every JSON response of `parse-receipt` and `chat-assistant` carries a `diagnostics` object that must never include user content; `chat-assistant` iterates the tool runner to sum usage; `parse-receipt` retries Gemini 500/503 within a 20-second budget (`GEMINI_MAX_ATTEMPTS`). Under Build & test commands: `node benchmark/run.mjs freeze|receipts|chat|report`, its separate `benchmark/package.json`, fixtures gitignored; change the `npm test` line from "unit tests for `src/lib/*` only" to also name `benchmark/lib.test.js`.

#### 13. `PROGRESS.md` (Modify)

*   **Proposed Changes**: a short entry for issue #69: what was added, the two function redeploys, and the `GEMINI_MAX_ATTEMPTS` secret the owner sets and later deletes by hand.

No file under `src/` changes: the app ignores the new response field. No migration and no change to `src/lib/database.types.ts` or `supabase/tests/rls.test.sql`.

### Verification Plan

*   **Compilation/Build**: `npm run typecheck` (confirms the app still compiles). The edge functions are Deno files outside `tsc`; they are checked by deploying them and running the manual checks.
*   **Unit Tests**: `npm test`, including the new `benchmark/lib.test.js`.
*   **Static Analysis & Linting**: `npm run lint` with zero warnings, run once without `benchmark/node_modules` installed to confirm CI behaviour, and confirm it covers `benchmark/*.js` and `benchmark/*.mjs` (add an ESLint override for Jest globals in `benchmark/` if needed and list the config file as modified).
*   **Manual checks after deploying the functions** (owner, test account):
    *   Scanning one receipt in the app fills the form, and Kari returns a reply to one question.
    *   In browser developer tools (web build), the responses contain `diagnostics` with `calls`, token counts and an outcome, and no message text, amounts or store names.
    *   A multi-tool question shows more than one entry in `calls`, and the summed input tokens are larger than the last entry's alone.
    *   The Supabase log for the same requests shows one JSON line each, with the same `requestId`.
    *   A second request to the same instance shows `coldStart: false`.
    *   With `GEMINI_MAX_ATTEMPTS=1`, `maxAttempts` is 1 in the response. With the secret deleted and a temporarily invalid `GEMINI_MODEL`, Gemini's 404 is not retried (`calls` has one entry), the outcome is `upstream_error`, and the scan counter rises by exactly one.
    *   The retried path (`success_after_retry`, several `calls` entries, counter up by one) cannot be forced on demand; it is checked from the first runs in which Gemini returns a 503.
*   **E2E/Integration**: `node benchmark/run.mjs freeze`, then a pilot `node benchmark/run.mjs receipts --limit 5` and `node benchmark/run.mjs chat --limit 2`, then `node benchmark/run.mjs report <the two folders>`: the warm-up lines show `validation`, the run folders contain no receipt values, amounts, store names or message text, and the report shows n, median and max with p95/p99 blank.

--------------------------------------------------------------------------------

<!-- Provenance: Indicates initial structural drafting via EGM. -->

*Drafted with EGM*

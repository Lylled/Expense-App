# Stage 9: Implementation Readiness Test (single pass, uninterrupted mode)

Target: `docs/designs/ai-feature-measurement.md`, DetailedRange lines 294..409.
Context: `docs/egm/concepts_brief.md`, `CLAUDE.md`, `supabase/functions/parse-receipt/index.ts`, `supabase/functions/chat-assistant/index.ts`.
Reviewers: egm-implementation-readiness and egm-codebase-details (implementation-readiness-standard), egm-style (no standard). All ran. Codebase-details did not read `concepts_brief.md` (complete for code and SDK claims); it verified SDK claims against `@anthropic-ai/sdk` 1.16.0 source.

Verdicts: implementation-readiness FAIL (2 Blockers, 14 Major, 7 Nit); codebase-details FAIL (2 Blockers, 11 Major, 9 Nit); style 1 Blocker, 19 Major, 14 Nit.

Orchestrator check: the shared Blocker was verified directly. `parse-receipt/index.ts:81` declares `type CategoryOption = { id: string; label: string }` and line 109 requires `label`; `src/lib/receipt-scan.ts:144` sends `params.categoryOptions`.

---

## Blockers

### R-B1: Fixture category shape does not match the function (all three reviewers)
Item 8 (line 367), item 4 (line 334), item 5 (line 348), item 9 (line 372). Plan says `categories: [{ id, name }]` "in the shape src/lib/receipt-scan.ts sends". The function requires `{ id, label }` (index.ts:81, 104-111) and returns 400 at line 139 otherwise; the app sends `FlatCategoryOption = { id, label }` with flattened labels like "KOTI › Ruoka" (`src/components/category-dropdown.shared.ts:22-25`). Every benchmark scan would be `validation`; nothing is measured (no quota used). **Change:** `{ id, label }` everywhere; `history: [{ description, categoryId }]` (index.ts:81-82); `categoriesById` maps id to label; `item_categories` uses the same flattened labels; give the freeze procedure (query, archived categories, how the 150 history rows are chosen and ordered), as a `freeze-inputs` command or exact manual steps.

### R-B2: Kari question/check format undefined (implementation-readiness; also codebase M9, style M13)
Items 5, 8 (lines 349-350, 367). `checks: [...]` has no schema; month (absolute vs relative) and category (id/name/label) identification unstated; subcategory roll-up unstated though `get_expenses` filters exact `category_id` (chat-assistant 266-273); shared-category inclusion unstated; chart/proposal checks and "(as named)" undefined; nothing for `lookup`/`multi_tool` beyond `sum`. **Change:** exact JSON schema, e.g. `{ kind: 'sum', month: 'YYYY-MM', category: <label>|null, includeSubcategories: bool } | { kind: 'chart' } | { kind: 'proposal', field: 'proposedExpense'|'proposedBudget' }`; resolution rules; one filled example of each in `fixtures.example/questions.json`.

(Codebase-details also rated the "14 call sites" count a Blocker; consolidated here as Major R-M3, since it is a wrong number, not an unbuildable step.)

---

## Major

- **R-M1 `toolMs` cannot be built as written; `modelMs` wrong for Kari** (all three). SDK non-stream `#send` yields a completed message (BetaToolRunner.ts:331); tool execution (241-245) and the next API call happen inside one `next()`. **Change:** wrap each `betaZodTool` `run` with a timer, set `ms = elapsed - toolMs`, add `toolMs` to the v1 shape; or drop `toolMs` and redefine Kari `modelMs` as model + tool time.
- **R-M2 Diagnostics helper contract and failure handling unspecified** (all three). `jsonResponse(body, status, diagnostics)` has no outcome parameter; who calls `finishDiagnostics` and in what order is unclear; NFR's `diagnostics: null` try/catch is not placed; `warm = true` is never set, so every request reports `coldStart: true`; 204/405 responses (parse-receipt 185, 189; chat 170, 173) are plain `new Response` and contradict "every response". **Change:** exact signatures, e.g. `jsonResponse(body, status, d, outcome)` calling `finishDiagnostics` in try/catch; set `warm = true` in `newDiagnostics`; say "every JSON response" or include 204/405; one field table for both functions.
- **R-M3 Outcome mapping ambiguous; call-site count wrong** (all three). parse-receipt has 12 `jsonResponse` calls (193, 200, 208, 215, 220, 230, 233, 279, 286, 297, 302, 304), not 14. "connection failure or timeout -> `timeout` or `upstream_error`" undecided. Anthropic `APIConnectionError`/`APIConnectionTimeoutError` extend `APIError` with no status (error.ts:141, 153), so Kari never yields `timeout`; Claude 503 → `upstream_error` but Gemini 503 → `upstream_overloaded`. **Change:** `TimeoutError` → `timeout`, other fetch throw → `upstream_error`; `APIConnectionTimeoutError` → `timeout`; align 503; list each line with its outcome; state HTTP statuses unchanged.
- **R-M4 Retry loop parameters underspecified** (readiness, codebase). Clock start (handler vs first attempt); waits beyond attempt 3; invalid values (NaN, 0); no minimum per-attempt time; fallback when budget ends before the last attempt; `status` and `tokens` for failed attempts. **Change:** decide each (e.g. clamp attempts 1..3, `Math.max(1, Math.floor(Number(x)) || 3)`, minimum ~3 s left, `status: 0`, `tokens: null`).
- **R-M5 Token mappings** (all three). Gemini: `cachedContentTokenCount` is a subset of `promptTokenCount` (double-billing risk) and `thoughtsTokenCount` (billed as output) is ignored. Claude: `cache_read_input_tokens`/`cache_creation_input_tokens` are `number | null` (messages.ts:8378, 8383). **Change:** `input = prompt - cached`, `output = candidates + thoughts`, `cacheRead = cached`, `cacheWrite = 0`; `?? 0` for Claude; `costOf` tests for both.
- **R-M6 `prices.json` schema and lookup undefined** (all three). Diagnostics record reported model ids (Gemini `modelVersion`, Claude `message.model`, possibly dated) while code requests aliases (`gemini-flash-lite-latest`, `claude-sonnet-5-5`). Codebase-details flags a price inconsistency: $0.10 cache read vs $2 input is 5 %, while chat-assistant/index.ts:137 comments ~10 %; confirm one. **Change:** exact JSON fields, lookup rule (exact then prefix/alias), unknown-model behaviour (cost null + warning).
- **R-M7 `summarize` and `report` semantics** (all three). Success rate with `fallback_reply`; model error rate numerator/denominator (`auth`, `validation`, `internal`, `warmup`, `quota`); "per-day spread"; accuracy pooling vs distinct receipts; no before/after grouping in `summarize`; `report` CLI grammar and id format; E2E runs `report` without arguments. **Change:** formulas, CLI grammar, `summarize` signature with groups.
- **R-M8 Daily scan quota does not fit the receipt run** (all three). Warm-up + ~50 receipts > 50 (index.ts:31, 232); warm-up image unnamed. **Change:** cap at 49 or a quota-free warm-up (see Stage 5 IC-2); name the file; README checklist.
- **R-M9 Pilot size, `--limit`, repeats disagree** (readiness, style). 5 vs 10 per type; `--limit` first-n vs per-type; "repeat of failed calls" has no mechanism; unsent items after quota unclear. **Change:** one pilot size, `--limit` semantics, repeat flag or remove, unsent items handling.
- **R-M10 Receipt truth format and matching rules** (readiness, style). CSV decimal separator, date format, quoting; null total = wrong; item alignment when counts differ and denominator; "strip punctuation" breaks the "K-Market Kamppi" test (hyphen deletion gives "kmarket"); suffix removal only as final token. **Change:** specify each; replace punctuation with a space.
- **R-M11 Finnish amount detection underspecified** (readiness, style). Which spaces (U+0020, U+00A0, U+202F); whole-euro form; ungrouped digits; `chart` key always present (chat index.ts:440) so check `!= null`. **Change:** exact accepted patterns.
- **R-M12 Kari timeout and stop reasons** (codebase, style). SDK default timeout 600 000 ms (client.ts:2234) → platform kill with no diagnostics; `max_tokens` stop with partial text counts as `success`. **Change:** set a client `timeout` or document the limit; base `fallback_reply`/report on `stop_reason`.
- **R-M13 File boundary incomplete** (readiness, codebase). `benchmark/package-lock.json` not listed; `sharp` version unpinned; lint of `import 'sharp'` in CI without `benchmark/node_modules` unverified. **Change:** list the lockfile (committed or not), pin the range, confirm lint in CI or add an ignore.
- **R-M14 No phases or checkpoints** (readiness). Flat file list. **Change:** phases with exit checks (A: functions + manual diagnostics checks; B: lib + tests; C: run.mjs, fixtures.example, prices, README, .gitignore, pilot; D: docs).
- **R-M15 Verification does not test the retry path** (readiness). Only `GEMINI_MAX_ATTEMPTS=1` is checked. **Change:** manual checks for non-retried 404, retried 503 with `success_after_retry`, counter +1 only.
- **R-M16 Quota-refund decision not stated** (style). Brief lists it (concepts_brief lines 75, 138). **Change:** one sentence: no refund.
- **R-M17 `npm test`/lint claims vs CLAUDE.md** (style, readiness; codebase-details confirms jest picks up the file). **Change:** update CLAUDE.md:71 wording; verify lint claim.
- **R-M18 Privacy claim at line 403 overstated** (style). `run.json` holds free-text `notes`, command, commit; `calls.jsonl` holds outcome words, model names. **Change:** "no receipt values, amounts, store names or message text"; constrain `notes`.
- **R-M19 Source of `BENCH_EMAIL`/`BENCH_PASSWORD`** (style, readiness nit). **Change:** state env vs `.env.local`.

## Nits

- `requestBytes` needs `req.text()` + `JSON.parse` instead of `req.json()` (index.ts:213); bytes vs string length.
- `<NN>` counter, timezone of the date, same-day report filename collision; `--before`/`--after` id separator.
- Non-JSON body (gateway page) handling; sign-in failure / 526 reporting in the warm-up.
- Median for even n; expected Wilson interval for 45/50 (~0.786-0.957 at z = 1.96).
- Per-attempt timeout is not retried; whether each failed attempt's Gemini error body is logged (index.ts:285).
- Optional `toolErrors` count (tool failures become `is_error` results inside the SDK, BetaRunnableTool.ts:97-98).
- Baseline runs under 20 s, not 60 s; state in README.
- Wording: line 318 "fixed and documented"; line 320 redundant clause; line 332 "same decoding as" (name the rule); line 351 circular cache-write pricing; line 384 repeated "content-free"; line 394 "nothing in src/ touched" → "app still compiles"; line 398 "work as before" → observable results; write U+00A0 explicitly with a whole-euro example.

## Verified as correct (codebase-details)

chat-assistant:410 `toolRunner` and try/catch 409-429; awaiting the runner returns only the last message, iterating yields one `BetaMessage` per API call; SDK default `maxRetries` 2 and retry statuses 408/409/429/5xx; `message.model`, `stop_reason`, usage field names; counter before Gemini (225-237); four distinct 502 sites; `GEMINI_TIMEOUT_MS = 60_000` (35); `.gitignore` covers `benchmark/node_modules` and `.env*.local`; seed script env decoding; `IMAGE_QUALITY = 0.8`; PROGRESS.md, database.types.ts, rls.test.sql exist; every target file marked Create or Modify.

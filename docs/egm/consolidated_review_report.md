# Consolidated Review Report: AI feature measurement design

Target: `docs/designs/ai-feature-measurement.md` (409 lines, Status: Proposed). FeatureRange 1..293, DetailedRange 294..409.
Mode: uninterrupted full flow (Stages 5 → 6 → 7 → 8 → 9). Date: 2026-12-17.
GoldfishContext: `CLAUDE.md`, `supabase/functions/parse-receipt/index.ts`, `supabase/functions/chat-assistant/index.ts`, `docs/egm/concepts_brief.md` (linked from the target, added automatically). The tracking issue URL (GitHub issue 69) was left out because it repeats the brief.

Stage reports:
- Stage 5: `docs/egm/zoom_out_report.md` (ZO-*, IC-*)
- Stage 6: `docs/egm/comprehension_report.md` (C#*)
- Stage 7: `docs/egm/critic_report.md` (D-*, S-*, Y-*)
- Stage 8: `docs/egm/intermediate_zoom_out_report.md` (IZ-*)
- Stage 9: `docs/egm/implementation_readiness_report.md` (R-*)

Failed reviewers: none.

Overall: the design's direction holds (results files only, content-free diagnostics, iterating the tool runner, n-gated percentiles, no limit bypass). The FeatureRange needs two structural decisions and a set of definitions. The DetailedRange is **not implementation-ready**: two Blockers would make the benchmark measure nothing or guess at its own checks.

The document has not been edited. Every item below is a proposal for the author to decide on.

---

## 🔴 Blockers

**T1. Fixture category shape `{ id, name }` must be `{ id, label }`.**
`parse-receipt` requires `label` (index.ts:81, 104-111, 400 at 139); the app sends flattened labels (`category-dropdown.shared.ts:22-25`). As written, every benchmark scan returns `validation`. Fix items 4, 5, 8, 9; define `history: [{ description, categoryId }]`; give the freeze procedure (query, archived categories, selection and order of the 150 history rows). Verified directly by the orchestrator.

**T2. Define the Kari question/check schema, including subcategory and month rules.**
`checks: [...]` has no schema. Decide: absolute months (`YYYY-MM`) rather than "this month" (a campaign spans month boundaries); whether a category sum includes subcategories (the seed script books on both parents and children; `get_expenses` filters exact `category_id`); shared categories; how chart and proposal checks are written. Add one filled example per kind to `fixtures.example/questions.json`, and a `lib.test.js` case for the parent/child sum.

---

## 🟡 Major

### Structural decisions (recommended by Stage 8; reverse earlier author decisions)

**T3. Make the within-run paired comparison the primary before/after evidence.**
In after-fix runs, `calls[0]` gives "without retry" (outcome; `calls[0].ms + (totalMs - modelMs)`), the final outcome and `totalMs` give "with retry", under the same Gemini load. Keep at most one `GEMINI_MAX_ATTEMPTS=1` sanity day, or none. Replace the "baseline measures today's behaviour" claims with one caveat: attempt 1 has the 20 s budget, not 60 s. State that before/after applies to receipts only; Kari pools all runs. Conflicts with the drafting decision "spread over several days" and with brief section 8.

**T4. Drop the Gemini fallback model from this design.**
Move `GEMINI_FALLBACK_MODEL` to Future Improvements, to return if after-fix runs show same-model retries still failing. The 20 s budget often leaves it ~5 s; it mixes models into accuracy; it adds an open question and candidate-benchmarking days. If kept: unset for all measurement runs, "last attempt" wording everywhere, and accuracy split by answering model.

### Correctness of measurement

**T5. Warm-up must not consume a scan.** Use a deliberately invalid request (no `imageBase64`; `{ messages: [] }` for chat): validation runs before the counter in both functions (parse-receipt 218-221 vs 225; chat 192-193 vs 211). Expect outcome `validation`, stop on anything else. Add a comment in both functions that validation must stay ahead of the counter. Alternative: cap receipts at 49.

**T6. Client-assigned outcomes for responses without diagnostics.** `run.mjs` records `no_diagnostics` / `gateway_error` / `client_network_error` (by HTTP status) for platform kills, 526/546, non-JSON bodies, `diagnostics: null`, and counts them in the error rate. Test in `lib.test.js`. Stop the run on `diagnostics.outcome === 'quota'`, not on bare HTTP 429.

**T7. Kari timing: drop `toolMs` or measure it where tools run.** The "loop resumes" method cannot work (tool execution and the next API call happen inside one `next()`, BetaToolRunner.ts:331). Recommended (Stage 8): drop `toolMs`, label Kari's split "model + tool time". Alternative: wrap each `betaZodTool` `run` and add `toolMs` to the v1 shape.

**T8. One outcome list and an explicit mapping.** Make Goal 3 and the schema list match (`auth`). Remove "four 502 cases get distinct outcome words" (297 and 304 both → `invalid_output`). Correct "14 call sites" to 12 and list each line with its outcome. `TimeoutError` → `timeout`, other fetch throw → `upstream_error`; Anthropic `APIConnectionTimeoutError` → `timeout`; align Claude and Gemini 503; HTTP statuses unchanged. Qualify "429" (function's daily quota vs Gemini HTTP 429); state that a Gemini 429 from an exhausted project quota is not retried.

**T9. Define the rates and the accuracy rule.** Final success = `success + success_after_retry`; `fallback_reply` reported separately, not a success. Define model error rate (numerator, denominator; treatment of `auth`, `validation`, `internal`, `warmup`, `quota`). Accuracy per run over distinct receipts (n ≈ 50), never pooled across days; cross-day stability optional. Define or drop "per-day spread". Report flags runs whose `calls[].model` values differ.

**T10. Specify the diagnostics contract.** Exact signatures (e.g. `jsonResponse(body, status, d, outcome)` calling `finishDiagnostics` inside try/catch, falling back to `diagnostics: null`); set `warm = true` in `newDiagnostics`; "every JSON response" (204/405 excluded) or include them; one field table for both functions; drop or report `coldStart`/`requestBytes` (ZO-N3); `requestBytes` needs `req.text()` + `JSON.parse`.

**T11. Specify the retry parameters.** Start the 20 s budget just before the first Gemini attempt (not at handler start, which includes a body of up to 20 MB, `getUser` and the RPC); start an attempt only if remaining ≥ wait + a minimum attempt time; clamp `GEMINI_MAX_ATTEMPTS` (e.g. 1..3) with a parse rule; `status`/`tokens` for failed attempts; per-attempt timeout not retried. Add the typical case to the NFR: a failing request now waits up to the budget instead of 3.5-5.5 s.

**T12. Token mappings and price lookup.** Gemini: `input = prompt - cached`, `output = candidates + thoughts`, `cacheRead = cached`, `cacheWrite = 0`. Claude: `?? 0` for nullable cache fields. `prices.json` exact fields, lookup rule (exact, then prefix/alias), unknown model → cost null + warning. Confirm the cache-read price: $0.10 vs $2 input is 5 %, while chat-assistant/index.ts:137 says ~10 %.

**T13. Receipt truth format and matching rules.** CSV decimal point, ISO date, quoting; null = wrong; item alignment and denominator; replace punctuation with a space (the "K-Market Kamppi" test fails otherwise); full suffix list, removed only as the final token. Re-encode once when freezing fixtures (not per run), with `sharp().rotate()` and encoder version in `FIXTURE_VERSION`; reword "upload time matches" and name the measurement network.

**T14. Finnish amount detection.** Accepted spaces (U+0020, U+00A0, U+202F), whole-euro form, ungrouped digits, `chart != null`. Pin tests to `formatNumber` output.

**T15. Pilot size, `--limit`, repeats, `report` CLI.** One pilot size; `--limit` semantics; drop the "repeat of failed calls" allowance or flag repeats (`repeat: true`, excluded from first-run error rates); state whether unsent items after quota are written; full `report` grammar and id format; `summarize` signature with before/after groups.

**T16. Short Risks & Mitigations section (H2).** Workspace spend limit is shared with production Kari (headroom; stop runs N days before the demo; check usage the day before; claim narrowed to Claude spend); fixtures exist only in one gitignored folder (keep one off-laptop copy); paused project; seed the test account once per campaign and record the seed date. Delete the "Claude retry visibility" Open Question (it is decided).

**T17. Plan structure and verification.** Phases with exit checks (functions + manual checks; lib + tests; script, fixtures, prices, README, pilot; docs). Manual retry checks (non-retried 404, retried 503 → `success_after_retry`, counter +1 only). List `benchmark/package-lock.json`; pin `sharp`; confirm lint passes in CI without `benchmark/node_modules`. Update CLAUDE.md "`npm test` - unit tests for `src/lib/*` only". State the quota-refund decision (no refund). Kari: set a client `timeout` or document the 600 s SDK default; count final `stopReason` other than `end_turn` in the report.

**T18. Wording that overclaims.** Alt H "retries already remove most failures"; Alt G latency-target reference; "same RLS, quota and code paths as the app"; privacy claim at line 403 ("only ids, numbers and true/false") vs `notes`, model names, outcome words; constrain `notes`; log retention period stated with a source and kept separate from the 24 h query window.

---

## 🟢 Nits

**T19. Structure.** Promote Additional Resources and Future Improvements to H2; one canonical place per decision (latency headline, quota/retry rules, cost control); fix ASCII diagram padding (lines 95, 99, 100); consistent horizontal rules; tracking issue as a link; pin the SDK source link; record the 3-of-7 log evidence (counts and timestamps only); replace "Rejected by author" with one sentence pointing to the brief; optionally split bundled Alternatives F, G, H, J.

**T20. Terminology and wording.** "request" vs "model call" (rename or explain `calls`); "run folder" vs "report"; "pp.kk.vvvv" → DD.MM.YYYY; "proposal (expense or budget)"; define `history`; say once that the daily quotas are "the cost limit" (migration 018); gloss EGM/Goldfish; remove filler ("honest", "clear", "actually", "real", "as usual", "somewhat longer"); name `BENCH_EMAIL`/`BENCH_PASSWORD` source; `<NN>` counter, timezone, report filename collision; non-JSON and sign-in/526 handling in the warm-up; median for even n; Wilson 45/50 ≈ 0.786-0.957; optional `toolErrors`; small DetailedRange wording fixes listed in Stage 9 Nits.

---

## Rejected as over-engineering (Stage 8 recommendation; author may overrule)

IC-3 counting `fetch` wrapper for SDK retries; IC-4 `GEMINI_REQUEST_DEADLINE_MS` secret; D-M4 `config` object and report refusal logic (at most `maxAttempts` if a baseline day is kept); D-M8 time-of-day rotation and model pinning; D-N5 fixture content hash; D-M10 encrypted backup, re-identification via `requestBytes`, benchmark-only account; S-M4 new Alternatives entries for "aggregated results" and `sharp`; per-entry links for every rejection; S-M3 full return-path table beyond the corrected mapping; app base64 size comparison (D-M9).

---

## Traceability Matrix

| Task | Source findings |
| :--- | :--- |
| T1 | R-B1 (readiness B1, codebase B1, style B1) |
| T2 | R-B2, IZ-M4, C#12, codebase M9, style M13, D-N1 (partial) |
| T3 | ZO-M5, IC-1, D-M8, IZ-M2, IZ-N1, C#6, D-M2, Y-M3, ZO-N2, IC-4, D-M4 (partial) |
| T4 | ZO-M1, IZ-M3, D-M3 (partial), IC-5, Y-M5, Y-M6, Y-M7, C#8, S-N6 (G) |
| T5 | ZO-M3, IC-2, C#1, D-M1, Y-M13, IZ-N3, R-M8 |
| T6 | ZO-M4, D-M5 (second half), C#5 |
| T7 | ZO-M2, C#3, D-M6, IZ-M6, R-M1 |
| T8 | C#7, C#9, S-M3, Y-M2, Y-M8, Y-M10, D-N2, D-N3, ZO-N4 (count), ZO-N5 (429), IZ-N6, R-M3 |
| T9 | C#4, C#14, ZO-N4 (fallback_reply), D-M7 (first half), IC-5, Y-N13, R-M7 (rates) |
| T10 | R-M2, ZO-N3, D-N4, Stage 9 nit (`requestBytes`) |
| T11 | D-M3, R-M4, IZ-N4, Y-N16, Stage 9 nit (per-attempt timeout) |
| T12 | C#13, R-M5, R-M6 |
| T13 | R-M10, Y-M15, D-M9, Y-M4, ZO-N1, D-M7 (second half, optional) |
| T14 | D-N1, R-M11 |
| T15 | C#2, C#18, IZ-M5, Y-N12, R-M9, R-M7 (CLI) |
| T16 | D-M10 (trimmed), S-M1, IZ-M1, Y-M14, IZ-N2, S-N7, Y-N6, IZ-N5 |
| T17 | R-M12, R-M13, R-M14, R-M15, R-M16, R-M17, Y-M1, D-M5 (stop reasons) |
| T18 | Y-M5, Y-M6, Y-N10, Y-N11, R-M18, Y-M12 |
| T19 | S-M2, S-M5, S-N8, S-N9, S-N10, S-N11, Y-N5, Y-N7, D-N6 |
| T20 | Y-M9, Y-M11, C#10, C#11, C#15, C#16, C#17, Y-N1-N4, Y-N8, Y-N9, Y-N14, Y-N15, Y-N17, R-M19, Stage 9 nits |
| Rejected | IC-3, IC-4, D-M4, D-M8 (rotation, pinning), D-N5, D-M10 (backup, re-identification), S-M4, S-M3 (full table), D-M9 (base64 check) |

## Reviewer disagreements recorded

- Whether root `npm test` picks up `benchmark/lib.test.js`: style said no; design critic, Stage 5 zoom-out and codebase-details checked `package.json` (only `testPathIgnorePatterns`) and said yes. Resolved: yes; only CLAUDE.md's wording needs updating (T17).
- Fallback model (T4), paired comparison (T3), `toolMs` (T7), Risks section depth (T16), config in diagnostics (Rejected): Stage 8's recommendations are recorded; the author decides.

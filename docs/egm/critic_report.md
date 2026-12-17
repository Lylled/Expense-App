# Stage 7: Critic Review (single pass, uninterrupted mode)

Target: `docs/designs/ai-feature-measurement.md`, FeatureRange lines 1..293.
Context: `docs/egm/concepts_brief.md`, `CLAUDE.md`, `supabase/functions/parse-receipt/index.ts`, `supabase/functions/chat-assistant/index.ts`.
Reviewers: egm-design (feature-spec-standard), egm-structural (feature-spec-standard), egm-style (no standard). All ran; no failed reviewers.

Totals: design 10 Major / 6 Nit; structural 5 Major / 6 Nit; style 15 Major / 17 Nit. No Blockers.

Reviewer disagreement: style M1 says `benchmark/lib.test.js` is not picked up by `npm test`; design and zoom-out checked `package.json` (only `testPathIgnorePatterns` set, jest-expo default `testMatch`) and say it is. The claim in line 156 holds; only CLAUDE.md's "`src/lib/*` only" wording needs updating.

---

## Part A: Design critic (egm-design)

### D-M1 (Major): Receipt warm-up uses the last scan of every run (lines 61, 72-74, 155)
Warm-up + ~50 receipts = 51 calls against 50/day; counter increments before Gemini (parse-receipt 225-237). A quota-cut run scores a different subset, so accuracy and n are not comparable. **Change:** quota-free warm-up (OPTIONS, or a request rejected by validation) or cap fixtures at 49; mark quota-cut runs incomplete and exclude them from accuracy comparisons.

### D-M2 (Major): Baseline does not measure today's behaviour (lines 138, 192, 273)
20 s whole-request limit replaces the 60 s timeout in the same deploy. **Change:** configurable deadline with baseline at 60 s, or state "single attempt, 20 s deadline".

### D-M3 (Major): 20 s deadline can starve the fallback attempt; start point unclear (lines 62, 124, 138)
Worst case 5.5 + 1.3 + 5.5 + 2.6 s → third attempt starts ~15 s with ~5 s left. "From handler start" includes `req.json()` on up to 20 MB, `getUser` and the quota RPC. **Change:** start the deadline after body read and quota count; minimum time left before an attempt may start; justify 20 s with the arithmetic.

### D-M4 (Major): Diagnostics do not record settings in effect (lines 112-131, 192-193)
Before/after depends on a hand-set secret; whether a warm instance picks it up is unverified. **Change:** `config: { maxAttempts, deadlineMs, fallbackConfigured }` in diagnostics; report refuses runs whose config contradicts their label. Nit: set the secret to 1 before the step 1 deploy.

### D-M5 (Major): Kari misses truncated/unfinished answers; responses without diagnostics have no class (lines 32, 74, 145-147)
`fallback_reply` only on empty text; `max_tokens` or iteration-limit stops with text count as `success`. No total deadline for Kari; platform wall-clock kill, 526 or crash yields no diagnostics. **Change:** outcome from final `stop_reason` with separate words; explicit Anthropic client `timeout` and total deadline; script-side classes (`gateway_error` / `client_timeout`) by HTTP status.

### D-M6 (Major): Kari model time includes tool time (lines 125, 145)
**Change:** say exactly where timestamps are taken, or add a separate `toolMs`.

### D-M7 (Major): Repeated runs counted as separate samples; baseline cannot be re-scored (lines 34, 86, 156, 174-175)
Wilson over 50 × days inflates n (the brief section 7 warned). `calls.jsonl` holds only true/false, so a corrected matching rule cannot be re-applied. **Change:** accuracy per run with n = distinct receipts (or one vote per receipt); stability reported separately; keep parsed fields in a gitignored file beside fixtures.

### D-M8 (Major): Before/after confounded by Gemini load and model aliases (lines 36, 61, 192-194)
**Change:** within-run first-attempt vs final success as primary evidence; fix or rotate time-of-day window; pin model versions or don't compare runs with different reported versions; accuracy per answering model.

### D-M9 (Major): "Upload time matches" unsupported; bytes may differ from the app's (lines 30, 153)
Desktop line ≠ phone on mobile data; `sharp` q80 ≠ `expo-image-picker` 0.8 (`src/lib/receipt-scan.ts:67-74`); EXIF orientation may differ. **Change:** state the measurement network; check sizes against the app's base64 for a few photos; specify `sharp().rotate()`.

### D-M10 (Major): No Risks & Mitigations section; operational risks unhandled (whole document)
Uncovered: workspace spend limit also caps production Kari (demo-day risk); fixtures only in a gitignored local folder with no backup; project pause mid-run; test-account data drift; public `calls.jsonl` re-identification (`requestBytes` + receipt ids). **Change:** add the section with mitigations (headroom + pre-demo check, encrypted off-repo backup, pause handling, benchmark-only account).

### Design Nits
- D-N1: Kari "contains the expected number" has no matching rule (decimal comma, no-break space, rounding, €) (lines 35, 154).
- D-N2: Goal 3 outcome list lacks `auth` (line 32 vs 119-121).
- D-N3: `quota` ambiguous between function 429 and Gemini 429; where does exhausted Gemini 429 land.
- D-N4: "Every response" cannot include the 405 plain-text or 204 OPTIONS responses (lines 60, 112).
- D-N5: Record a fixture content hash in `run.json` besides `FIXTURE_VERSION` (line 170).
- D-N6: "Rejected by author" without link (lines 198-264).

Checked OK: jest picks up `benchmark/lib.test.js`; extra `diagnostics` key is ignored by `normalizeParsedReceipt`.

---

## Part B: Structural (egm-structural)

Heading map: Overview, Problem, Goals, Non-Goals, Open Questions, Decisions, CUJs (1-3), Technical Plan (Components, Part 1-3, Cost control, Rollout), Alternatives A-K, NFR, then H3 Additional Resources and H3 Future Improvements with no H2 parent. Risks & Mitigations missing.

- S-M1 (Major): No Risks & Mitigations section; risk material scattered (lines 49-54, 198-264, 268-275). Unstated: benchmark runs against production with a real account; fallback model confounds Goal 8; daily caps make p95 per type and p99 unrealistic; paused project, stale price table, moving alias. **Change:** add H2 after Alternatives, pointing back to NFRs.
- S-M2 (Major): All 11 alternatives say "Rejected by author" with no link; B and K rationales state only the decision. **Change:** drop attribution and state trade-offs, or link issue #69 / concepts brief decision; rewrite B and K.
- S-M3 (Major): Outcome lists differ (line 32 vs 119-121); line 141 "four 502 cases get distinct outcome words" false (parse-receipt 297 and 304 both → `invalid_output`). **Change:** one list; table mapping every return path in both functions (incl. chat-assistant 427, 439) to an outcome; fix the claim.
- S-M4 (Major): Reversal of the brief's "aggregated results only" (line 64; brief line 92) has no Alternatives entry; `sharp` re-encoding has no alternative. **Change:** add entries.
- S-M5 (Major): "Additional Resources" and "Future Improvements" are H3 under NFR (lines 279, 285). **Change:** promote to H2.
- S-N6: Alternatives F, G, H, J bundle two options each; G's rationale answers only one.
- S-N7: Open Question "Claude retry visibility" (line 54) is decided; move to Risks.
- S-N8: Decisions repeated with different dates (latency headline lines 30/65/CUJ 3; quota/retry 62/66/140; cost control vs Alt I).
- S-N9: ASCII diagram borders misaligned (lines 95, 99, 100).
- S-N10: Tracking issue is a bare URL; log query and SDK source (281-283) unlinked/unpinned.
- S-N11: Horizontal rules used inconsistently (lines 9, 266, 277, 292).

---

## Part C: Style (egm-style)

### Major
- Y-M1: "which the root `npm test` already picks up" (line 156) — contested, see top; update CLAUDE.md wording.
- Y-M2: "four 502 cases get distinct outcome words" (line 141) is false; give explicit mapping.
- Y-M3: Baseline "measures today's behaviour" (lines 192, 275); say "single attempt, no fallback, 20 s limit" or keep 60 s.
- Y-M4: "request size and upload time match" (line 153); say size approximates, upload reflects the benchmark machine.
- Y-M5: Alt H "Retries and the fallback model already remove most failures" (line 246) is unsupported; reword as expectation.
- Y-M6: Alt G (238-239) refers to unadopted latency targets and guesses "least likely attempt to succeed".
- Y-M7: "last attempt" vs "third attempt" (lines 62, 138).
- Y-M8: "429" has two meanings (lines 32, 138, 274); qualify each.
- Y-M9: "Call" means benchmark request, model call and function request; define "request" vs "model call".
- Y-M10: Outcome lists differ (line 32 vs 119-121).
- Y-M11: "results file" vs "run folder" vs "report" (lines 15, 37, 172-176).
- Y-M12: Log retention vague and conflated with the 24 h query window (lines 21, 134, 203, 221); state period with source.
- Y-M13: Warm-up + ~50 receipts exceeds the limit (lines 61, 72, 155).
- Y-M14: Workspace spend limit (lines 185, 274) disables Kari for all users when hit and does not cap Gemini; state consequence, narrow claim.
- Y-M15: Matching rules contain an open list ("suffixes such as Oy and Ab", lines 160-163); list all; define category comparison.

### Nit
- Y-N1 "Honest summary statistics" (31); Y-N2 "clear", "actually" (30, 36); Y-N3 "somewhat longer" (30); Y-N4 "A real reliability problem" (23).
- Y-N5 3-of-7 evidence cannot be re-checked (282); record counts/timestamps in repo.
- Y-N6 line 54 belongs in Decisions; Y-N7 redundancy Decisions vs Technical Plan (60-66, 183/251).
- Y-N8 "about 1 s and then 2 s" (138); Y-N9 "a clear message" (155); Y-N10 "same RLS, quota and code paths as the app" (151) overclaims.
- Y-N11 privacy lists disagree (179 vs 270); free-text `notes` in `run.json` can leak content.
- Y-N12 CUJ 1 end of run ambiguous: are remaining calls sent (74).
- Y-N13 "per-day spread" undefined (86); Y-N14 "as usual" (191), name migration 018 (246).
- Y-N15 "its own unreliability" (257), "Goldfish reviews" jargon (281).
- Y-N16 NFR gives only the worst case; typical failed-request wait rises from 3.5-5.5 s to up to 20 s (273).
- Y-N17 "proposed expense" omits budget proposals (`propose_set_budget`, chat-assistant 365) (30).

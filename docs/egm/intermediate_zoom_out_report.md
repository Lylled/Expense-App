# Stage 8: Intermediate Zoom Out

Target: `docs/designs/ai-feature-measurement.md` (full file, not edited since Stages 5-7).
Context: GoldfishContext files plus `zoom_out_report.md`, `comprehension_report.md`, `critic_report.md`.
Reviewer: egm-zoom-out (standard: zoom-out-standard). Ran; no failed reviewers.

Verdict: PASS WITH CHANGES. No Blockers, 6 Majors, 6 Nits.

The prior reviews raised about 90 items; about a dozen are essential. Two structural simplifications (drop the fallback model; make the within-run paired comparison the primary before/after evidence) remove most of the "add more machinery" requests.

## A. Conflict resolutions (recommendations)

1. **Fallback model: drop it.** Move `GEMINI_FALLBACK_MODEL` to Future Improvements; bring back if after-fix runs show same-model retries still failing. Removes the Open Question, candidate-benchmarking quota days, per-model accuracy (IC-5, D-M8), most of D-M3, Y-M5, Y-M6, C#8/Y-M7, half of S-N6. Reverses an author decision (line 62, Alt G); if kept, leave it unset for every measurement run in this design.
2. **Before/after: paired within-run comparison primary; shrink or drop baseline days.** `calls[0]` outcome and `calls[0].ms + (totalMs - modelMs)` = "without retry"; final outcome and `totalMs` = "with retry". At most one `GEMINI_MAX_ATTEMPTS=1` sanity day. The 60 s vs 20 s finding (C#6, D-M2, Y-M3, ZO-N2, IC-4) becomes a one-sentence caveat; reject IC-4's deadline secret. Conflicts with the author's "spread over several days" (line 61) and brief section 8; present as a recommendation.
3. **Config in diagnostics (D-M4): one field at most.** Reject the `config` object and refusal logic. If a baseline day is kept, add `maxAttempts`; otherwise `calls.length` suffices. Set the secret before first deploy only if a baseline is kept.
4. **Risks section (D-M10, S-M1): short, ~4 bullets.** Keep: workspace spend limit shared with production Kari; fixtures only in one gitignored folder (keep one off-laptop copy); paused project (already handled). Reject: re-identification via `requestBytes`, benchmark-only account, moving S-N7 into Risks (just delete that Open Question).
5. **Kari model vs tool time: drop `toolMs`.** Label Kari's split "model + tool time" vs "rest". No fix depends on Supabase query time. Tool-timer wrapper only if wanted for the demo.
6. **Per-model accuracy: not needed if A1 adopted.** Report flags a run whose `calls[].model` values differ.

## B. Triage of Comprehension and Critic changes

**Essential:**
- Warm-up uses a scan (C#1, D-M1, Y-M13, ZO-M3, IC-2): adopt IC-2's invalid-request warm-up (verified: parse-receipt validates at 218-221 before counter at 225; chat-assistant 192-193 before 211). Reject "mark quota-cut runs incomplete".
- Client-assigned outcomes for responses without diagnostics (ZO-M4, D-M5 second half).
- One pilot size; define `--limit` (C#2).
- Define success rate and model error rate; `fallback_reply` status (C#4, ZO-N4).
- HTTP status of upstream overload (C#5): script stops on `diagnostics.outcome === 'quota'`.
- One outcome list; remove "four 502 cases distinct" claim (C#7, D-N2, S-M3, Y-M2, Y-M10). Reject S-M3's full table.
- Accuracy over distinct receipts per run (D-M7 first half); cross-day stability optional.
- Reword "upload time matches", name measurement network (D-M9, Y-M4); reject base64 size check.
- CLAUDE.md "`src/lib/*` only" wording (ZO-N4, Y-M1).

**Simplify:**
- D-M5: no new outcome words or Kari deadline (Non-Goals rule fixes out); report counts final `stopReason` other than `end_turn`.
- D-M3: start the 20 s budget just before the first Gemini attempt; start an attempt only if remaining ≥ wait + minimum attempt time.
- D-M7 second half: optional gitignored raw parsed fields.
- ZO-N1: re-encode once when freezing fixtures.

**Reject as over-engineering:** IC-3 counting fetch wrapper; IC-4 deadline secret; D-M4 refusal logic; D-M8 time-of-day rotation and model pinning; D-N5 fixture hash; D-M10 encrypted backup and re-identification; S-M4 new Alternatives entries; S-M2/D-N6 per-entry links (one sentence pointing to the brief); IC-5/C#18 extras.

**Harmless nits for one editing pass:** C#8-17; S-M5, S-N9, S-N11; Y-M8, Y-M9, Y-M11, Y-M12, Y-M15, Y-N11, Y-N16, Y-N17; ZO-N3.

## C. Findings

- **IZ-M1 (Major)** Cost control (183-187), NFR Cost (274), Alt I: workspace spend limit also caps production Kari; benchmark days near the demo can disable Kari; does not cap Gemini. **Change:** Risks bullet; headroom, stop runs N days before demo, check usage the day before; narrow claim to Claude.
- **IZ-M2 (Major)** Goal 8, CUJ 3, Rollout 2-4, line 61: separate-day comparison. **Change:** adopt A2.
- **IZ-M3 (Major)** line 62, Part 1, line 51, Alt G, Rollout 3, Impl section 1: fallback model is a hidden second feature. **Change:** A1.
- **IZ-M4 (Major, missed by all prior reviews)** Goal 6, CUJ 2, Part 2, `expectedFor`: "sum of category X" does not define whether subcategories are included; the seed script books on both parents and subcategories (seed-test-data.mjs 70-79). Relative months ("tämä kuukausi") cross month boundaries over a multi-day campaign. **Change:** state the parent/child rule, word questions unambiguously with absolute months, add a `lib.test.js` case.
- **IZ-M5 (Major, missed)** Impl section 8 (line 367, "repeat of failed calls"): re-sending failed calls biases the error rate down. **Change:** each request its own row, `repeat: true`, excluded from first-run error rates; or drop the allowance.
- **IZ-M6 (Major)** Goal 1, Part 1, line 319: `toolMs` approach cannot work. **Change:** A5.
- **IZ-N1 (Nit, missed)** CUJ 3: before/after applies to receipts only; Kari pools all runs.
- **IZ-N2 (Nit, missed)** README: seed once per campaign (seed data is relative to today, random amounts); record seed date.
- **IZ-N3 (Nit)** invalid-request warm-up for both functions; comment in both that validation stays ahead of the counter.
- **IZ-N4 (Nit)** NFR line 273: add typical case (failing request waits up to the budget instead of 3.5-5.5 s).
- **IZ-N5 (Nit)** delete Open Question line 54.
- **IZ-N6 (Nit)** state whether Gemini 429 from an exhausted project quota is retried; recommend not.

## D. Reuse

`.env.local` decoding copied from the seed script (acceptable); Finnish amount matching duplicates `src/lib/number-format.ts` (acceptable; pin tests to `formatNumber` output incl. no-break space); no statistics code to reuse.

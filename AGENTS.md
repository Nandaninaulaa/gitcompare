# gitcompare Agent Instructions

Read [MERGING_RULES.md](MERGING_RULES.md) before triaging issues, reviewing PRs, or merging.

## Repository Settings
- **Repository:** `Kuldeeep18/gitcompare`
- **Target branch:** `master`
- **Required CI checks:** `Lint, typecheck, test and build (Node 20)`, `Lint, typecheck, test and build (Node 22)`, and `WOCS Pre-Merge Label Check`
- **Automation:** Manual maintainer review and merge only (no auto-merge bot; never enable auto-merge).

## Key Rules
- **Stargazer gate:** Always check live paginated stargazers (`gh api --paginate repos/Kuldeeep18/gitcompare/stargazers --jq ".[].login"`), case-insensitively. Approve pending `action_required` CI runs on starred non-draft PRs.
- **Pre-merge WOCS labels:** Apply exact lowercase `wocs` + **exactly one** of `level 1`, `level 2`, or `level 3` **before** merging (never inflate difficulty). Note that adding labels triggers a `WOCS Pre-Merge Label Check` workflow run that may need approval on fork PRs before merging.
- **Issue-first & holds:** 1 open assigned issue per contributor at a time; release overdue holds (>24h with no open linked PR) and assign waiting eligible starred contributors.
- **Daily cap:** Maximum **2 merged PRs per contributor per UTC day** in this repository.
- **Code review checks:** Review full diffs for TypeScript strictness, ESLint, Vitest coverage, stale-request cancellation, light/dark Tailwind v4 semantic tokens, and CSV/export safety.
- **Post-merge & safety:** Verify linked issues close. Never commit, print, or post secrets, tokens, or webhook URLs.

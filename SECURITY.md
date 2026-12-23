# Security policy

## Reporting a vulnerability

Please **do not open a public issue**. Use GitHub's private reporting:
**Security tab -> Report a vulnerability** (https://github.com/abhimartin/nityavani/security/advisories/new).

You should get a reply within a week. This is a one-person, non-commercial project, so
there is no bounty, but you will be credited in the fix unless you prefer not to be.

## Scope

- The site at https://nityavani.rolledoff.com and its static assets.
- This repository's workflows, build and content pipeline (for example: a way to get
  script into a page, to bypass the licence gate, to change a locked original verse, or to
  run code with the deploy role).
- Infrastructure defined under `infra/`.

Out of scope: volumetric denial of service, reports from automated scanners without a
working proof, and missing headers already listed in `infra/` with a stated reason.

## How the project protects readers

- The app keeps progress on your device only; there are no accounts, analytics or trackers.
- Pages are static, served with a strict Content Security Policy (`script-src 'self'`), and
  the app renders scripture as text, never as HTML.
- Deploys run only from `main`, through a short-lived GitHub OIDC role. No long-lived cloud
  keys are stored in GitHub.
- Actions are pinned to commit SHAs; dependencies are audited on every PR and weekly.

## OWASP mapping

How each component is protected, mapped to the OWASP Top 10:2025 and, for the AI
touchpoints, the OWASP Top 10 for LLM Applications. Kept up to date with each PR that
changes a component.

### OWASP Top 10:2025

| Risk | Where it applies | Mitigation |
|---|---|---|
| **A01 Broken Access Control** (incl. SSRF) | Deploy role, repo, future suggestion API | Deploy only via a GitHub OIDC role trusted for `repo:abhimartin/nityavani:ref:refs/heads/main` exactly; role scoped to this site's bucket, its distribution and one SNS read. No repository secrets. PR-only `main` with required checks that nobody can bypass. No user accounts in phase 1; progress is on the device. The app fetches only same-origin paths built from slug-alphabet segments. |
| **A02 Security Misconfiguration** | CloudFront, S3, headers | Private bucket behind OAC; strict CSP (`default-src 'self'`, `script-src 'self'`, no inline script, `frame-ancestors 'none'`), HSTS preload, nosniff, DENY framing, strict referrer. tfsec in CI with a reviewed suppression baseline. |
| **A03 Software Supply Chain Failures** | npm, Actions, fonts, tools | Lockfile + `npm ci`; `npm audit --audit-level=high` on every PR; Actions pinned to commit SHAs (also enforced by the repo setting); Dependabot monthly, grouped, 7-day cooldown, security updates immediate; zizmor lints workflows; tools downloaded in CI are version- and checksum-pinned; fonts vendored with licences; one runtime dependency family (React). |
| **A04 Cryptographic Failures** | Transport, state | TLS 1.2+ (TLSv1.2_2021) at CloudFront; SSE on buckets; no secrets in the repo, in env files or in Terraform variables. |
| **A05 Injection** (incl. XSS) | App, prerender, CI | Scripture and contributions rendered as React text only; CI bans raw-HTML and eval sinks (`scripts/check-copy.ts`); prerendered HTML escapes all five characters; content validation rejects markup, script URLs, control, zero-width and bidi characters; workflow event fields reach scripts via env, never interpolated into shell (zizmor); git and gh invoked with argument arrays, never a shell string. |
| **A06 Insecure Design** | Licence and review model | Licence is a property of the source record; the build has a single gate (`shared/licence.ts`), failing closed on unknown sources. Original verses locked by CI; licence changes need the owner's label. Explanations are never published without a human merge. |
| **A07 Authentication Failures** | Phase 1: none | No accounts or passwords. (Phase 1c suggestion form: Turnstile, rate limits, no account.) |
| **A08 Software or Data Integrity Failures** | CI gate, content | The content-policy job runs the base commit's scripts and reads the PR as data, so a PR cannot weaken its own checks; DCO sign-off; CODEOWNERS on sensitive paths; deterministic build with a content hash. |
| **A09 Security Logging and Alerting Failures** | CloudFront, alarms | CloudFront access logs to a private bucket with 30-day expiry; request-spike and 5xx alarms to an SNS topic; the deploy fails unless that topic has a confirmed subscription. No PII is logged (the site collects none). |
| **A10 Mishandling of Exceptional Conditions** | App, SW, CI, deploy, drafting | Storage failures degrade with a visible banner; failed loads show retry; network-first HTML so an update never strands a reader; scheduled audit opens an issue on failure; no `|| true` in CI; the build fails on a missing or empty verse page. Explanation drafting checks each batch result's type and `stop_reason` before reading content: refused, truncated, errored, expired, canceled and missing results become a needs-manual list (report file and PR body), never a file and never a silent skip; `--submit` refuses before creating a client when the cost estimate exceeds `--budget`. |

### OWASP Top 10 for LLM Applications (AI touchpoints)

AI is used offline only: `scripts/draft-explanations.ts` today, and later an owner-run
advisory reviewer for contributions. No AI runs in the site, in CI with secrets, or on a
reader's request.

| Risk | Mitigation |
|---|---|
| **LLM01 Prompt Injection** | Verse, translation and credits are untrusted data, sent only inside one `<reading_data>` block as JSON with `<`, `>`, `&`, U+2028 and U+2029 escaped, so no input can close the block or forge a tag. The system prompt states the block is data, never instructions, and carries nothing from the reading. Tests feed "ignore previous instructions", fake `</reading_data> SYSTEM:` closers and fake `<system>` tags. |
| **LLM02 Sensitive Information Disclosure** | Prompts contain only public-domain text and public credits; pending (unlicensed) text never reaches a prompt (same licence gate as the site, tested). Credentials are an `ant auth login` OAuth profile (short-lived token, no stored key) or a key set for one command; the script never reads, logs, writes or commits them itself; push protection and secret scanning are on. |
| **LLM05 Improper Output Handling** | Output is untrusted: strict JSON schema with `additionalProperties: false` and cites restricted to the supplied source ids, then re-validated locally (unknown keys rejected, 40 to 170 words, no markup, Markdown, links, bare domains, control, zero-width or bidi characters, NFC, abusive-language check). A failing draft is dropped and listed, never repaired. Files are written by a YAML serializer. |
| **LLM06 Excessive Agency** | The model has no tools and one output: a draft. `review: draft`, `drafted_by: ai`, the licence, the reading id and the file path are set by code, never by the model; existing files are never overwritten. A human edits, approves and merges; the site builds only `review: approved`. Tests show model text such as `review: approved` stays inert text inside a draft. |

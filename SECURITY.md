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

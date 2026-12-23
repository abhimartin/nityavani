# Nityavani (नित्यवाणी)

*The daily word.* A free, non-commercial daily reading from the Hindu scriptures, as an
installable web app: **https://nityavani.rolledoff.com** (not yet live).

Choose one or more tracks and get one reading a day: the original verse, a human
translation (public domain or licensed), and a short plain-language explanation that is
drafted with AI, reviewed by a person, and labelled as such.

Launch tracks: Bhagavad Gita, Hanuman Chalisa, Thirukkural, Upanishads, Ramcharitmanas.

- No account, no ads, no analytics, no trackers. Progress stays on your device.
- **Human translations only.** Each source's licence is recorded in `sources/`, and only
  public-domain or licensed text is ever built into the site.
- **This repository is the review queue.** Every reading and explanation is a file; every
  change is a pull request; merging is the approval.

## Repository map

| Path | What |
|---|---|
| `content/<track>/` | `track.yml`, `readings/<slug>.yml` (one per reading), `explanations/<slug>.yml` |
| `content/festivals/<year>.yml` | Festival calendar, each date cited to a panchang |
| `sources/<id>.yml` | One record per text source: licence, credit, URL, reasoning |
| `shared/` | Content model, licence gate, calendar maths, transliteration (used by app and scripts) |
| `scripts/` | Content build, validation, CI policy checks, importers, explanation drafting |
| `app/` | The React + Vite PWA |
| `infra/` | Terraform: S3 + CloudFront + ACM (applied by the owner, never by CI) |

## Licences

Code MIT; reviewed explanations and reader contributions CC BY-SA 4.0; each source text its
own licence. See `LICENSE` and `LICENSES/README.md`.

## Contributing

See `CONTRIBUTING.md` and `CODE_OF_CONDUCT.md`. Security reports: `SECURITY.md`.

## Deploying

Owner steps (bootstrap, Terraform, Cloudflare DNS, alarm subscription, repo variables) are
in `docs/runbook.md`. Pushes to `main` deploy through a GitHub OIDC role; there are no
stored keys or repository secrets.

## Drafting explanations (owner only, costs money)

Explanations are drafted offline with the Claude Message Batches API, written as
`review: draft` files, and opened as one PR per track. Nothing is published until you edit a
draft, set `review: approved` and `reviewed_by`, and merge.

Default model: **Claude Fable 5.2** (`claude-fable-5-2`) at effort `medium`, paid from the
$100 promotional credit, which covers the Batches API and **expires 2027-01-04**. Submit and
collect before then.

**Credentials: no stored key.** Sign in once with the `ant` CLI. It keeps a short-lived OAuth
token that refreshes itself, so there is no long-lived key to leak:

```bash
brew install anthropics/tap/ant
xattr -d com.apple.quarantine "$(brew --prefix)/bin/ant"
ant auth login --profile nityavani   # browser sign-in; pick the workspace to bill
```

Bill a workspace of its own (Console → Workspaces, e.g. `nityavani`) with a monthly spend
limit of about $90: the token is bound to that workspace, so the limit caps everything these
commands can spend. Each paid command below selects the profile for that one command with
`ANTHROPIC_PROFILE=nityavani`. `--dry-run` needs no credentials.

An exported `ANTHROPIC_API_KEY` or `ANTHROPIC_AUTH_TOKEN` overrides the profile; unset it if
`ant auth status` shows the wrong source. The script still accepts `ANTHROPIC_API_KEY` set for
one command (from the Keychain, never pasted) if you cannot use `ant`.

### (a) The sample: 10 Gita verses (about $0.70)

```bash
# Prompt and cost. No API call, no key.
npm run draft-explanations -- --track gita --sample 10 --dry-run

# Submit one batch of 10 verses spread across all 18 chapters (same 10 every time).
ANTHROPIC_PROFILE=nityavani \
  npm run draft-explanations -- --track gita --sample 10 --submit

# Usually within the hour: validate, write drafts, report failures and real cost, open a PR.
ANTHROPIC_PROFILE=nityavani \
  npm run draft-explanations -- --collect all
```

Read the drafts in the PR before going further. Merge or close the sample PR before the full
run; until its files are on `main`, the full run drafts those 10 verses again.

### (b) The full run: every track

```bash
npm run draft-explanations -- --track all --dry-run

ANTHROPIC_PROFILE=nityavani \
  npm run draft-explanations -- --track all --submit

ANTHROPIC_PROFILE=nityavani \
  npm run draft-explanations -- --collect all
```

`--submit` sends one batch per track and records the batch ids in `.drafts/manifest.json`
(gitignored); `--collect all` picks up every uncollected batch, skips any still running (run
it again later), and opens one PR per finished track.

### (c) Reading the cost

- **Before:** `--dry-run` prints input and output tokens and dollars per track and in total,
  at Batches API prices for the chosen `--model`, and the share of `--budget` (default $90,
  leaving headroom under the $100 credit). It cannot call the API, so it estimates from
  characters, conservatively, plus a thinking allowance per reading by effort (thinking is
  always on and billed as output). After a collected run with the same model and effort, it
  uses the measured average output instead, with a 1.5x margin.
- **The guard:** `--submit` refuses (exit 3, nothing sent) when the estimate for everything it
  would send exceeds `--budget`. The uncalibrated estimate for the full run at `medium` on
  Fable 5.2 is about $77 (low $43, high $134), so the guard alone does **not** force the
  sample first: run (a) and read its drafts before (b) anyway, because the sample is what
  shows whether the prompt produces usable explanations. Do not split the full run into several under-budget commands to get around this: the
  budget applies per command, not to the credit.
- **No double submits:** `--submit` also refuses (exit 4, nothing sent) when any reading it
  would send is already in a batch that has not been collected, and names that batch. Run
  `--collect all` first. It checks only this checkout's `.drafts/manifest.json`, so submit
  and collect from one machine.
- **After:** `--collect` prints, and puts in each PR body, the measured usage from the API
  (input, cache write, cache read, output, of which thinking) and the actual cost at batch
  prices. The Anthropic Console's usage page is the final word.

### Options and failures

- `--model claude-fable-5-2 | claude-opus-5-5 | claude-sonnet-5-5 | claude-haiku-5-5`
  (allowlist). `--effort low | medium | high | xhigh | max`; defaults: Fable 5.2 and Opus 5.5
  `medium`, Sonnet 5.5 and Haiku 5.5 `low`. `--limit N` takes the first N readings of a track,
  `--sample N` takes N spread across it. `--no-pr` writes files without branching.
- A reading the model declines (`stop_reason: refusal`), that runs out of tokens, that errors,
  expires or is canceled, that fails validation, or that the batch returns nothing for, gets
  **no file**. It is listed in the PR body and in `.drafts/needs-manual-<track>-<batch>.md`
  for you to write by hand. The API's automatic refusal fallback is not available for
  batches.
- The model sees only public-domain text and credits, inside a delimited data block; it has
  no tools and cannot approve anything. Output that fails validation (shape, length, links,
  markup, unknown citations) is dropped and listed, never repaired. See `scripts/lib/drafting.ts`.

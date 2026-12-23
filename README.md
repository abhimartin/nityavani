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
`review: draft` files, and opened as a PR. Nothing is published until you edit a draft, set
`review: approved` and `reviewed_by`, and merge.

```bash
# 1. See exactly what would be sent, and the cost. No API call, no key needed.
npm run draft-explanations -- --track gita --limit 60 --dry-run

# 2. Submit. The key is read from the macOS Keychain into the environment of this one
#    command only; it is never written to a file or a shell profile.
ANTHROPIC_API_KEY=$(security find-generic-password -s anthropic-api-key -w) \
  npm run draft-explanations -- --track gita --limit 60 --submit

# 3. About an hour later: validate, write drafts, open a PR.
ANTHROPIC_API_KEY=$(security find-generic-password -s anthropic-api-key -w) \
  npm run draft-explanations -- --collect msgbatch_...
```

Store the key once with `security add-generic-password -s anthropic-api-key -a "$USER" -w`
(it prompts; do not paste the key on the command line). Set a monthly spend limit on the key
in the Anthropic Console.

- Default model `claude-haiku-5-5` (cheapest); `--model claude-sonnet-5-5` for richer prose.
- Cost, Batches API at half price, deliberately pessimistic estimate printed by `--dry-run`:
  60 readings with Haiku is about $0.01 to $0.05; a whole 700-verse Gita is well under $1 with
  Haiku and about $3 to $5 with Sonnet.
- The model sees only public-domain text and credits, inside a delimited data block; it has
  no tools and cannot approve anything. Output that fails validation (shape, length, links,
  markup, unknown citations) is dropped and listed, never repaired. See `scripts/lib/drafting.ts`.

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

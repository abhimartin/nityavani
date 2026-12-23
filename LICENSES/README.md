# Licences in this repository

| What | Where | Licence |
|---|---|---|
| Code, build scripts, infrastructure, workflows | `app/`, `shared/`, `scripts/`, `infra/`, `.github/`, root config | MIT (`/LICENSE`) |
| Reviewed explanations | `content/*/explanations/` | CC BY-SA 4.0 (`CC-BY-SA-4.0.txt`) |
| Reader contributions (perspectives and corrections; phase 1c) | `content/**` | CC BY-SA 4.0, declared by the contributor (PR checkbox, or the in-app form before the owner turns it into a PR) |
| Original verses | `content/*/readings/` (`original:`) | Public domain (ancient and medieval texts). The transcription used is credited on its source record. |
| Translations | `content/*/readings/` (`translations:`) | Per source: see `sources/<id>.yml`, field `licence`, with `licence_basis` explaining why |
| Generated transliteration | `content/*/readings/` (`transliteration:`) | Produced deterministically by `shared/translit.ts` from the original; no separate rights |

## How licences are enforced

- Each translation source has `licence: public-domain | licensed | pending`. The build
  (`shared/licence.ts`) emits text only from `public-domain` and `licensed` sources.
  `pending` sources (for example Gita Press, asked 2026-12-21) are wired in and never shown.
  A test (`test/licence.test.ts`) builds a fixture with pending text and asserts it reaches
  no output file.
- Changing a source's `licence` requires the owner's `licence-change` label on the PR (CI).
- Public domain is judged for **both India and the United States**: India life + 60 years
  (Copyright Act 1957 s.22) and US publication before 1 January 1931 (or not restored under
  the URAA). The reasoning for each source is in its `licence_basis`.
- Where a digital source's terms ask for attribution (Wikisource's CC BY-SA wrapper,
  sacred-texts' link-back request, a Project Madurai header), the source record says so and
  the app shows that credit with the text.

## Explanations are labelled

Explanations drafted with AI say so on the page ("Explanation drafted with AI and reviewed
by <name>"), even after a human has edited and approved them. AI never translates verses.

## Fonts

The app self-hosts Noto Serif Devanagari and Noto Serif Tamil (400 and 600, script subsets,
woff2, from the Fontsource 5.3.1 packages) under the SIL Open Font License 1.1:
`OFL-1.1-NotoSerifDevanagari.txt`, `OFL-1.1-NotoSerifTamil.txt`. Self-hosted rather than
loaded from Google Fonts so that no third party sees a reader's visit and the CSP can stay
`font-src 'self'`.

It also self-hosts Noto Sans Meetei Mayek (400, Meetei Mayek subset, woff2, from the
Fontsource 5.3.1 package) under the same licence, `OFL-1.1-NotoSansMeeteiMayek.txt`, for the
Manipuri spelling of the name in the masthead's name band. The band's other scripts
(Bengali and Assamese, Gurmukhi, Gujarati, Odia, Telugu, Kannada, Malayalam) use the
reader's system fonts and ship nothing.

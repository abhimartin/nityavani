# Contributing to Nityavani

Thank you for wanting to help. Nityavani is a free, non-commercial daily scripture reader:
one reading a day, the original verse, a human translation, and a short plain-language
explanation. Everything readers see comes from this repository, and **every change is a
pull request the owner reviews and merges**. Merging is the approval; nothing is
published automatically.

## What you can propose

| You want to... | Edit | Notes |
|---|---|---|
| Improve or add an explanation | `content/<track>/explanations/<slug>.yml` | Plain language, 60 to 150 words, with at least one reference in `cites` |
| Fix a typo in a translation | `content/<track>/readings/<slug>.yml` (`translations:`) | Must match the printed public-domain edition named in `sources/<id>.yml`. Modernising the wording is not a correction |
| Correct an original verse | `content/<track>/readings/<slug>.yml` (`original:`) | Locked by CI. Name the printed edition and page; the owner may unlock it with a label |
| Suggest a festival date or note | `content/festivals/<year>.yml` | Cite the panchang you checked |
| Suggest a new source or track | Open an issue first | Licence research comes before any text |

**Contributors may change files under `content/` only.** CI rejects a contribution that
touches app code, workflows, infrastructure, source records or licences. If you think one of
those needs changing, open an issue.

## What counts as a reference

A reference lets a reader check what you wrote. Good references:

- a named book with edition and page or verse ("Besant, *The Bhagavad Gita*, 4th ed. 1922, 2.47");
- a source id from `sources/` (`besant-1922`);
- a link to a public-domain scan or transcription on an allowed host: Wikisource, Project
  Gutenberg, archive.org, Project Madurai, sacred-texts.com.

Interpretations differ across traditions, and that is welcome. If yours differs from the
existing explanation, say which tradition or teacher it follows and cite them. Disagreement
becomes a cited perspective, never a fight (see CODE_OF_CONDUCT.md).

## Rules every PR must pass (CI, no exceptions)

- **Licence.** Your own words, or public domain in both India and the US. No text copied
  from a modern translation, commentary, website or app, even a short line. Quoting a
  sentence of someone else's modern prose is copying.
- **No AI-generated translations.** Translations are human and public domain or licensed.
  Explanations drafted with AI are labelled as such and reviewed line by line by a human.
- **Plain text only.** No HTML, no Markdown links, no scripts. Links only to the hosts above.
- **Sign-off (DCO).** Each commit ends with `Signed-off-by: Your Name <email>`; `git commit -s`
  adds it. It certifies the [Developer Certificate of Origin](https://developercertificate.org).
  A GitHub noreply address is fine.
- **The PR checkbox** confirming own work or public domain, CC BY-SA 4.0, no copyrighted text.
- **Schema.** `npm run validate` must pass. It checks every field, Unicode normalisation (NFC),
  length limits, hidden characters and links.

## Licence of your contribution

By submitting, you license explanations, perspectives and other content you write under
**CC BY-SA 4.0** and code under **MIT**. You will be credited by your GitHub name or the
display name you give in the PR.

## Running it locally

```bash
npm ci
npm run validate        # schema and safety checks on content/
npm test
npm run dev             # http://localhost:5173
```

Node 22.18 or newer (24 recommended).

## Reviews take time

This is maintained by one person. A PR may wait a week or two. Explanations for sensitive
verses may get a second reader before they are merged.

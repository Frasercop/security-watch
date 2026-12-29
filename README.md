# security-watch
This repo is to collect, review, and write in simple English inforamtion about security news and related information.

People can create a new Issue to recommend information for a discussion and a review.

## Submit a security-related resource

Open a new issue and include:

- A link to the resource.
- Links to related technical data, such as an RSS feed or API.
- A short explanation of why it is useful.
- Links to reliable third-party sources that can help validate it.

## Suggest a site update

Open a new issue explaining the change you'd like. To make the change yourself, fork this repository, create a branch in your fork, and open a pull request with your changes for review.

## Project guidelines

- Read the [contributing guide](CONTRIBUTING.md) before submitting a resource or site update.
- Follow the [security policy](SECURITY.md) when handling vulnerability information.
- Help keep discussions welcoming by following the [Code of Conduct](CODE_OF_CONDUCT.md).
- Original text and documentation are under [CC BY 4.0](LICENSE).
- Code is under [GNU GPLv3 (GPL-3.0-only)](LICENSE-CODE).
- Third-party material remains under its source's terms.

When opening an issue, use the resource or site-update template. Pull requests also have a template to help with review.

## CSO Online feed review

Fetch the CSO Online RSS feed and create unpublished review candidates with:

```bash
npm run import:cso
```

Candidates are Markdown files in `review/candidates/`, outside Astro's `src/pages/`
and `public/` directories, so they are not included in the site's routes or build
output. Each file contains metadata only: the article title, publication date,
original link, feed identifier, and import date. The importer does not fetch
article pages or copy article descriptions or other article text. It skips existing
candidates without overwriting manual review edits.

Review a candidate in `review/candidates/`: confirm its relevance, verify its
publication date and key claims against reliable sources, and add links to those
sources. Then write a short summary in your own words. Change `status` from
`needs-review` to `approved` only after completing the manual review. These files
remain unpublished; publishing an article requires a separate, deliberate
implementation step.

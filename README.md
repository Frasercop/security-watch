# security-watch
This repo is to collect, review, and write in simple English inforamtion about security news and related information.

People can create a new Issue to recommend information for a discussion and a review.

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

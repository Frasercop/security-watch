import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { FEED_URL, importFeed, parseFeed } from "../scripts/import-cso-feed.mjs";

const importedAt = new Date("2026-12-29T18:00:00.000Z");

test("keeps feed metadata and original link without copying article or description text", () => {
  const xml = `<?xml version="1.0"?>
    <rss version="2.0"><channel><item>
      <title>Example security story</title>
      <link>https://www.csoonline.com/article/123/example.html?utm_source=rss</link>
      <guid>story-123</guid>
      <pubDate>Tue, 29 Dec 2026 17:00:00 GMT</pubDate>
      <description><![CDATA[<p>Useful <strong>short excerpt</strong>.</p><script>ignore this</script>${"x".repeat(400)}]]></description>
      <content:encoded><![CDATA[Do not copy the full article text.]]></content:encoded>
    </item></channel></rss>`;

  const [candidate] = parseFeed(xml, importedAt);

  assert.equal(candidate.source, "CSO Online");
  assert.equal(candidate.sourceFeed, FEED_URL);
  assert.equal(candidate.guid, "story-123");
  assert.equal(candidate.title, "Example security story");
  assert.equal(candidate.publishedAt, "2026-12-29T17:00:00.000Z");
  assert.equal(
    candidate.link,
    "https://www.csoonline.com/article/123/example.html?utm_source=rss",
  );
  assert.equal(candidate.status, "needs-review");
  assert.equal(candidate.importedAt, importedAt.toISOString());
  assert.equal("excerpt" in candidate, false);
  assert.equal("description" in candidate, false);
  assert.equal("content" in candidate, false);
  assert.equal(
    candidate.id,
    parseFeed(
      `<rss version="2.0"><channel><item>
        <title>Same story</title>
        <link>https://www.csoonline.com/article/123/example.html</link>
      </item></channel></rss>`,
      importedAt,
    )[0].id,
  );
});

test("parses Atom alternate links", () => {
  const xml = `<feed xmlns="http://www.w3.org/2005/Atom">
    <entry>
      <title>Atom security story</title>
      <link rel="self" href="https://www.csoonline.com/feed/item.xml" />
      <link rel="alternate" href="https://www.csoonline.com/article/456/atom.html" />
      <updated>2026-12-29T17:00:00Z</updated>
      <summary>Atom excerpt</summary>
    </entry>
  </feed>`;

  const [candidate] = parseFeed(xml, importedAt);

  assert.equal(candidate.link, "https://www.csoonline.com/article/456/atom.html");
  assert.equal("excerpt" in candidate, false);
  assert.equal(candidate.publishedAt, "2026-12-29T17:00:00.000Z");
});

test("imports drafts once and does not overwrite a reviewed candidate", async () => {
  const outputDirectory = await mkdtemp(path.join(os.tmpdir(), "cso-candidates-"));
  const xml = `<rss version="2.0"><channel><item>
    <title>Importable story</title>
    <link>https://www.csoonline.com/article/789/story.html</link>
    <description>Short excerpt</description>
  </item></channel></rss>`;
  let requestedUrl;
  const fetchImpl = async (url) => {
    requestedUrl = url;
    return {
      ok: true,
      status: 200,
      headers: new Headers(),
      text: async () => xml,
    };
  };

  try {
    const first = await importFeed({ fetchImpl, outputDirectory, importedAt });
    const [filename] = await readdir(outputDirectory);
    const candidatePath = path.join(outputDirectory, filename);
    const draft = await readFile(candidatePath, "utf8");
    assert.match(draft, /status: "needs-review"/);
    assert.match(draft, /source: "CSO Online"/);
    assert.match(draft, /title: "Importable story"/);
    assert.match(draft, /link: "https:\/\/www\.csoonline\.com\/article\/789\/story\.html"/);
    assert.doesNotMatch(draft, /excerpt:|Short excerpt/);
    assert.match(draft, /Confirm this resource is relevant/);
    assert.match(draft, /Check the publication date and key claims against reliable sources/);
    assert.match(draft, /## Supporting sources/);
    assert.match(draft, /## Your summary in your own words/);
    await writeFile(candidatePath, "manually reviewed");
    const second = await importFeed({ fetchImpl, outputDirectory, importedAt });

    assert.equal(requestedUrl, FEED_URL);
    assert.deepEqual(first, { imported: 1, duplicates: 0, candidates: 1 });
    assert.deepEqual(second, { imported: 0, duplicates: 1, candidates: 1 });
    assert.equal(await readFile(candidatePath, "utf8"), "manually reviewed");
  } finally {
    await rm(outputDirectory, { recursive: true, force: true });
  }
});

test("rejects invalid XML instead of reporting a successful empty import", () => {
  assert.throws(() => parseFeed("<rss><channel>"), /Invalid RSS\/Atom XML/);
});

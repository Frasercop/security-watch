import { createHash } from "node:crypto";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { XMLParser, XMLValidator } from "fast-xml-parser";

export const FEED_URL = "https://www.csoonline.com/feed/";
const MAX_FEED_BYTES = 5 * 1024 * 1024;
const DEFAULT_OUTPUT_DIRECTORY = fileURLToPath(
  new URL("../review/candidates/", import.meta.url),
);

const parser = new XMLParser({
  attributeNamePrefix: "@",
  htmlEntities: true,
  ignoreAttributes: false,
  parseTagValue: false,
  processEntities: true,
  textNodeName: "#text",
  trimValues: true,
});

function textValue(value) {
  if (typeof value === "string" || typeof value === "number") {
    return String(value).trim();
  }
  if (Array.isArray(value)) {
    return textValue(value[0]);
  }
  if (value && typeof value === "object") {
    if (value["#text"] !== undefined) {
      return textValue(value["#text"]);
    }
    if (value["@href"] !== undefined) {
      return textValue(value["@href"]);
    }
  }
  return "";
}

function atomLink(value) {
  const links = Array.isArray(value) ? value : [value];
  const preferred =
    links.find(
      (link) =>
        link &&
        typeof link === "object" &&
        (!link["@rel"] || link["@rel"] === "alternate"),
    ) ?? links[0];
  return textValue(preferred);
}

function parsePublishedDate(value) {
  const rawDate = textValue(value);
  if (!rawDate) return null;

  const timestamp = Date.parse(rawDate);
  return Number.isNaN(timestamp) ? null : new Date(timestamp).toISOString();
}

function normalizeLink(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_.+|fbclid|gclid)$/i.test(key)) url.searchParams.delete(key);
    }
    url.searchParams.sort();
    return url.toString();
  } catch {
    return null;
  }
}

function entryList(document) {
  const entries = document.rss?.channel?.item ?? document.feed?.entry ?? [];
  return Array.isArray(entries) ? entries : [entries];
}

export function parseFeed(xml, importedAt = new Date()) {
  const validation = XMLValidator.validate(xml);
  if (validation !== true) {
    throw new Error(`Invalid RSS/Atom XML: ${validation.err.msg}`);
  }

  const document = parser.parse(xml);
  const importedDate = new Date(importedAt);
  if (Number.isNaN(importedDate.getTime())) {
    throw new Error("Invalid import timestamp");
  }

  const candidates = [];
  for (const entry of entryList(document)) {
    const title = textValue(entry.title);
    const link =
      entry.link && typeof entry.link === "object"
        ? atomLink(entry.link)
        : textValue(entry.link);
    const normalizedLink = normalizeLink(link);
    if (!title || !normalizedLink) continue;

    candidates.push({
      id: createHash("sha256")
        .update(normalizedLink)
        .digest("hex")
        .slice(0, 16),
      status: "needs-review",
      source: "CSO Online",
      sourceFeed: FEED_URL,
      guid: textValue(entry.guid ?? entry.id) || null,
      title,
      publishedAt: parsePublishedDate(
        entry.pubDate ?? entry.published ?? entry.updated ?? entry.date,
      ),
      link,
      importedAt: importedDate.toISOString(),
    });
  }
  return candidates;
}

function candidateMarkdown(candidate) {
  const fields = [
    ["id", candidate.id],
    ["status", candidate.status],
    ["source", candidate.source],
    ["sourceFeed", candidate.sourceFeed],
    ["guid", candidate.guid],
    ["title", candidate.title],
    ["publishedAt", candidate.publishedAt],
    ["link", candidate.link],
    ["importedAt", candidate.importedAt],
  ];
  const frontmatter = fields
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join("\n");

  return `---\n${frontmatter}\n---\n\n## Manual review\n\n- [ ] Confirm this resource is relevant to Security Watch.\n- [ ] Check the publication date and key claims against reliable sources; add links below.\n\n## Supporting sources\n\n## Your summary in your own words\n\n`;
}

export async function importFeed({
  fetchImpl = fetch,
  outputDirectory = DEFAULT_OUTPUT_DIRECTORY,
  importedAt = new Date(),
} = {}) {
  const response = await fetchImpl(FEED_URL, {
    headers: { accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`Feed request failed: HTTP ${response.status}`);
  }

  const contentLength = Number(response.headers.get("content-length"));
  if (contentLength > MAX_FEED_BYTES) {
    throw new Error(`Feed is larger than the ${MAX_FEED_BYTES}-byte limit`);
  }
  const xml = await response.text();
  if (Buffer.byteLength(xml, "utf8") > MAX_FEED_BYTES) {
    throw new Error(`Feed is larger than the ${MAX_FEED_BYTES}-byte limit`);
  }

  const candidates = parseFeed(xml, importedAt);
  await mkdir(outputDirectory, { recursive: true });

  let imported = 0;
  let duplicates = 0;
  for (const candidate of candidates) {
    const filename = `cso-${candidate.id}.md`;
    const filepath = path.join(outputDirectory, filename);
    try {
      await writeFile(filepath, candidateMarkdown(candidate), {
        encoding: "utf8",
        flag: "wx",
      });
      imported += 1;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      duplicates += 1;
    }
  }

  return { imported, duplicates, candidates: candidates.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = await importFeed();
    console.log(
      `CSO Online: imported ${result.imported} candidate(s); skipped ${result.duplicates} duplicate(s).`,
    );
    if (result.candidates === 0) {
      console.log("No valid feed entries were found.");
    }
  } catch (error) {
    console.error(`CSO Online import failed: ${error.message}`);
    process.exitCode = 1;
  }
}

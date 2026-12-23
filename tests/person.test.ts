import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { CASE_STUDIES, EARLIER_WORK } from "../config/case-studies.mjs";
import { PERSON, SITE_URL, profilePageJsonLd } from "../config/person.mjs";
import { siteConfig } from "../config/site";
import { buildLlmsTxt } from "../lib/llms-txt";

/**
 * `config/person.mjs` feeds text that visitors never see directly: the hidden
 * summary on the desktop page, the structured data and /llms.txt. All of it is
 * only legitimate while it repeats what the archived home page visibly says,
 * so these hold it to that page.
 */

const ARCHIVE = path.resolve(__dirname, "../public/archive/smithkipnis");

/** The page's text as a reader sees it: tags out, entities in, one space. */
function visibleText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&rsquo;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}

test("the bio is the archived home page's own words", async () => {
  const text = visibleText(await readFile(path.join(ARCHIVE, "index.html"), "utf8"));
  for (const sentence of [PERSON.tagline, PERSON.industries, PERSON.patents.text]) {
    assert.ok(text.includes(sentence), `not on the archived home page: "${sentence}"`);
  }
});

test("every profile and the patents link are linked from the archived home page", async () => {
  const html = (await readFile(path.join(ARCHIVE, "index.html"), "utf8")).replace(/&amp;/g, "&");
  for (const url of [...PERSON.profiles.map((profile) => profile.url), PERSON.patents.url]) {
    assert.ok(html.includes(`href="${url}"`), `${url} is not linked from the archived home page`);
  }
});

test("the person config agrees with the site config", () => {
  assert.equal(PERSON.name, siteConfig.name);
  assert.equal(SITE_URL, siteConfig.url);
  assert.ok(siteConfig.description.startsWith(PERSON.role));
});

test("structured data names the person and their profiles", () => {
  const { mainEntity } = profilePageJsonLd();
  assert.equal(mainEntity["@type"], "Person");
  assert.deepEqual(
    mainEntity.sameAs,
    PERSON.profiles.map((profile) => profile.url)
  );
});

test("every archived page declares one canonical address and its author", async () => {
  const pages: [string, string][] = [
    ["index.html", `${SITE_URL}/`],
    ["casestudies/index.html", `${SITE_URL}/website/casestudies`],
    ...[...Object.keys(CASE_STUDIES), ...EARLIER_WORK.map((project) => project.slug)].map(
      (slug): [string, string] => [
        `casestudies/${slug}/index.html`,
        `${SITE_URL}/website/casestudies/${slug}`,
      ]
    ),
  ];
  for (const [file, canonical] of pages) {
    const html = await readFile(path.join(ARCHIVE, file), "utf8");
    assert.equal(html.match(/rel="canonical"/g)?.length, 1, `${file}: expected one canonical`);
    assert.ok(html.includes(`<link rel="canonical" href="${canonical}" />`), `${file}: wrong canonical`);
    const [, json] = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) ?? [];
    assert.ok(json, `${file}: no structured data`);
    assert.doesNotThrow(() => JSON.parse(json), `${file}: structured data is not valid JSON`);
  }
});

test("llms.txt links every case study page", () => {
  const txt = buildLlmsTxt();
  assert.ok(txt.startsWith(`# ${PERSON.name}\n`));
  for (const slug of [...Object.keys(CASE_STUDIES), ...EARLIER_WORK.map((project) => project.slug)]) {
    assert.ok(txt.includes(`(${SITE_URL}/website/casestudies/${slug})`), `${slug} missing from llms.txt`);
  }
});

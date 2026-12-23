/**
 * `/llms.txt`: a plain-markdown map of the site for language models, in the
 * shape llmstxt.org describes — a title, a one-line summary, then sections of
 * links.
 *
 * Built from the same config as the pages it points at, so there is no second
 * copy of the case study list to keep in step. Nothing reads this file for
 * certain: no assistant has committed to the convention. It is here because it
 * is nearly free, and it never says more than the pages do.
 */

import { PERSON, SITE_URL } from "@/config/person.mjs";
import { siteConfig } from "@/config/site";
import { ARCHIVE_ROOT } from "@/lib/archive-site";
import { EARLIER_WORK_LINKS, WORK_LINKS, type WorkLink } from "@/lib/work-links";

function entry(link: WorkLink): string {
  const context = [link.role, link.org, link.years].filter(Boolean).join(", ");
  const detail = [context, link.summary].filter(Boolean).join(". ");
  const line = `- [${link.title}](${SITE_URL}${link.archivePath})`;
  return detail ? `${line}: ${detail}` : line;
}

export function buildLlmsTxt(): string {
  const sections = [
    `# ${PERSON.name}`,
    `> ${PERSON.role} ${PERSON.tagline}`,
    [PERSON.industries, PERSON.patents.text].join(" "),
    [
      "## Portfolio",
      `- [Home](${SITE_URL}${ARCHIVE_ROOT}): About ${PERSON.name}, industries, patents and speaking engagements`,
      `- [Case studies](${SITE_URL}${ARCHIVE_ROOT}/casestudies): Index of all case studies`,
    ].join("\n"),
    ["## Case studies", ...WORK_LINKS.map(entry)].join("\n"),
    ...(EARLIER_WORK_LINKS.length > 0
      ? [["## Earlier work", ...EARLIER_WORK_LINKS.map(entry)].join("\n")]
      : []),
    [
      "## Profiles and contact",
      ...PERSON.profiles.map((profile) => `- [${profile.label}](${profile.url})`),
      `- [Patents](${PERSON.patents.url})`,
      `- [Email](mailto:${siteConfig.email})`,
    ].join("\n"),
  ];
  return `${sections.join("\n\n")}\n`;
}

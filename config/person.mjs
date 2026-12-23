/**
 * Who the site is about, for the things that read it without rendering it:
 * search crawlers, AI assistants and link unfurlers.
 *
 * Nothing here is new copy. Every sentence and link already appears on the
 * archived home page (`public/archive/smithkipnis/index.html`), which stays
 * the hand-authored original; `tests/person.test.ts` fails if the two drift.
 * This file exists so the desktop's server-rendered summary, the structured
 * data and `/llms.txt` all say the same thing as the page a visitor sees.
 *
 * Plain .mjs, like `case-studies.mjs`, so `scripts/build-archive.mjs` can
 * import it as well as the app.
 */

/** Mirrors `siteConfig.url` in config/site.ts. */
export const SITE_URL = "https://smithkipnis.com";

export const PERSON = {
  name: "Adam Smith-Kipnis",
  /** The first sentence of `siteConfig.description`. */
  role: "Product design leader for AI and emerging technology.",
  /** The archived home page's headline. */
  tagline:
    "I build and lead teams that turn complex technologies into intuitive experiences.",
  /** The archived home page's lede, as written there. */
  industries:
    "I’ve helped some of the most ambitious companies create hardware and software products across industries, including, cybersecurity, healthcare, fintech, hearables, fitness, sports, IoT, AR, and games.",
  patents: {
    text: "Many of my inventions have been patented.",
    url: "https://patents.google.com/?inventor=smith-kipnis&num=100&patents=false",
  },
  image: "/headshot.jpg",
  /** The archived site's footer links, in its order. */
  profiles: [
    { label: "LinkedIn", url: "https://linkedin.com/in/adamsmithkipnis" },
    { label: "Medium", url: "https://adamsmithkipnis.medium.com/" },
    { label: "X", url: "https://x.com/adamsmithkipnis" },
    { label: "Bluesky", url: "https://bsky.app/profile/adamsk.bsky.social" },
    { label: "GitHub", url: "https://github.com/adamsmithkipnis/" },
  ],
};

/** One id for the person, so every page's markup points at the same entity. */
export const PERSON_ID = `${SITE_URL}/#person`;

/** schema.org Person: the name tied to the profiles that are also this person. */
export function personJsonLd() {
  return {
    "@type": "Person",
    "@id": PERSON_ID,
    name: PERSON.name,
    url: SITE_URL,
    image: `${SITE_URL}${PERSON.image}`,
    description: `${PERSON.role} ${PERSON.tagline}`,
    sameAs: PERSON.profiles.map((profile) => profile.url),
  };
}

/** The home page, either address of it: a profile page about the person. */
export function profilePageJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url: SITE_URL,
    name: PERSON.name,
    mainEntity: personJsonLd(),
  };
}

/**
 * A case study, attributed to the person by id. No dates: the pages state
 * project years, not when they were published, and an invented one would be
 * worse than none.
 */
export function caseStudyJsonLd({ title, description, image, url }) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: title,
    ...(description ? { description } : {}),
    image: `${SITE_URL}${image}`,
    url: `${SITE_URL}${url}`,
    mainEntityOfPage: `${SITE_URL}${url}`,
    author: { "@type": "Person", "@id": PERSON_ID, name: PERSON.name, url: SITE_URL },
  };
}

/** JSON for a script tag: `<` escaped so no string in it can close the tag. */
export function serializeJsonLd(data) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

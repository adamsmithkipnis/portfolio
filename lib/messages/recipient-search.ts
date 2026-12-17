const OWNER_NAMES = ["adam", "kipnis", "smithkipnis"];
const MIN_PREFIX = 3;

/**
 * Whether a recipient search looks like someone trying to reach the site's
 * owner, who is deliberately not a contact: no AI speaks as him.
 */
export function isOwnerSearch(query: string): boolean {
  return query
    .toLowerCase()
    .split(/[\s-]+/)
    .some(
      (word) =>
        word.length >= MIN_PREFIX &&
        OWNER_NAMES.some((name) => name.startsWith(word))
    );
}

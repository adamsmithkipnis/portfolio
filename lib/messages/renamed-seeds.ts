import type { Conversation } from "@/types/messages";

// Saved conversations override the seeds, so a renamed seed needs its old name
// replaced in the saved copy. A name the visitor chose is left alone.
const RENAMED_SEEDS: Record<string, { from: string; to: string }> = {
  "82d337cc-36a6-4a62-bd34-dd4b35c37141": { from: "The Demo", to: "Xerox Parc Demo" },
};

export function applySeedRenames(conversation: Conversation): Conversation {
  const rename = RENAMED_SEEDS[conversation.id];
  return rename && conversation.name === rename.from
    ? { ...conversation, name: rename.to }
    : conversation;
}

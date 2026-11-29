import type { Metadata } from "next";
import { IOSShell } from "@/components/ios/ios-shell";

// The iOS shell while it is being built (docs/ios-shell.md). Unlinked and kept
// out of search: a phone on `/` still gets the archived site until the shell
// takes over.
export const metadata: Metadata = {
  title: "iOS",
  robots: { index: false, follow: false },
};

export default function IOSPage() {
  return <IOSShell />;
}

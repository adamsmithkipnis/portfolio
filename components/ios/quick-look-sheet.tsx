"use client";

import dynamic from "next/dynamic";
import { Download } from "lucide-react";
import type { PreviewFileType } from "@/components/apps/preview/preview-window";
import { Sheet } from "@/system/ios/sheet";

const PreviewApp = dynamic(() => import("@/components/apps/preview/preview-app").then((mod) => mod.PreviewApp), {
  ssr: false,
});
const TextEditApp = dynamic(
  () => import("@/components/apps/textedit/textedit-app").then((mod) => mod.TextEditApp),
  { ssr: false }
);

export type QuickLookItem =
  | { kind: "preview"; path: string; url: string; fileType: PreviewFileType }
  | { kind: "text"; path: string; content: string };

/**
 * Quick Look: how iOS shows a document without an app of its own. Preview and
 * TextEdit have no place on a phone, but their frameless readers do the work
 * here, which is what lets a file in Files (the resume, a case study section)
 * open at all.
 */
export function QuickLookSheet({ item, onDismiss }: { item: QuickLookItem; onDismiss: () => void }) {
  const name = item.path.split("/").pop() || "Untitled";
  return (
    <Sheet
      title={name}
      onDismiss={onDismiss}
      topInset="calc(var(--ios-safe-top) + 0.5rem)"
      leading={
        // A file with an address of its own can be kept: the browser saves it
        // (or, on iOS, opens its own viewer, which has Share and Save to Files).
        item.kind === "preview" && item.fileType === "pdf" ? (
          <a
            href={item.url}
            download={name}
            aria-label={`Download ${name}`}
            data-testid="ios-quick-look-download"
            className="flex h-11 w-11 items-center justify-center text-ios-system-blue"
          >
            <Download size={22} />
          </a>
        ) : null
      }
    >
      <div className="h-full" data-testid="ios-quick-look">
        {item.kind === "preview" ? (
          <PreviewApp isMobile filePath={item.path} fileUrl={item.url} fileType={item.fileType} />
        ) : (
          <TextEditApp isMobile initialFilePath={item.path} initialContent={item.content} />
        )}
      </div>
    </Sheet>
  );
}

import { getLocalPreviewAssetUrl, PROJECTS_DIR } from "@/lib/file-route-utils";

export const PREVIEW_TITLE_BAR_HEIGHT = 44;

export function getPdfProxyUrl(fileUrl: string): string {
  if (fileUrl.startsWith("/api/preview/pdf?")) {
    return fileUrl;
  }
  // A file of this site's own needs no proxy: the reader can fetch it as it
  // is. Going through the proxy would have the server fetch its own origin,
  // which a protected preview deployment answers with a sign-in page.
  if (fileUrl.startsWith("/") && !fileUrl.startsWith("//") && !fileUrl.startsWith("/api/")) {
    return fileUrl;
  }
  return `/api/preview/pdf?url=${encodeURIComponent(fileUrl)}`;
}
const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "ico"];

export function getPreviewMetadataFromPath(
  filePath: string
): { fileUrl: string; fileType: "image" | "pdf" } | null {
  const ext = filePath.split(".").pop()?.toLowerCase() || "";
  const fileType: "image" | "pdf" | null = ext === "pdf" ? "pdf" : IMAGE_EXTENSIONS.includes(ext) ? "image" : null;
  if (!fileType) return null;

  if (filePath.startsWith(PROJECTS_DIR + "/")) {
    const relativePath = filePath.slice(PROJECTS_DIR.length + 1);
    const parts = relativePath.split("/");
    const repo = parts[0];
    const repoPath = parts.slice(1).join("/");
    const fileUrl = `https://raw.githubusercontent.com/adamsmithkipnis/${repo}/main/${repoPath}`;
    return { fileUrl, fileType };
  }

  const localPreviewUrl = getLocalPreviewAssetUrl(filePath);
  if (localPreviewUrl) {
    const fileUrl = localPreviewUrl;
    return { fileUrl, fileType };
  }

  return null;
}

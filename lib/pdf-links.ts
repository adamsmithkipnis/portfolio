// Describes the links embedded in a PDF for Preview's link layer.

export interface PdfLinkTarget {
  href: string;
  /** What assistive tech and the tooltip call the link. */
  label: string;
  /** Web pages open beside the desktop; mail and phone links hand off in place. */
  newTab: boolean;
}

/** The target of an external PDF link, or null if its scheme isn't one we open. */
export function getPdfLinkTarget(url: string | undefined): PdfLinkTarget | null {
  if (!url) return null;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  switch (parsed.protocol) {
    case "http:":
    case "https:":
      return {
        href: parsed.href,
        label: `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`,
        newTab: true,
      };
    case "mailto:":
      return { href: parsed.href, label: `Email ${parsed.pathname}`, newTab: false };
    case "tel:":
      return { href: parsed.href, label: `Call ${parsed.pathname}`, newTab: false };
    default:
      return null;
  }
}

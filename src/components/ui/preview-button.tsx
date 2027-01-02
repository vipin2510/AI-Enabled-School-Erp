"use client";

// Opens a PDF/document URL in a new tab for inline preview before printing or
// saving. Implemented as a plain anchor (not fetch → blob → window.open) for two
// reasons: (1) a real anchor click is always treated as a user gesture, so it is
// never popup-blocked; (2) pointing the tab at the actual route URL lets the
// browser's native PDF viewer render it — Edge/Chrome render `blob:` PDF URLs
// blank in a new tab, which is what made the preview come up empty. The route
// responds with `Content-Disposition: inline`, so the PDF displays rather than
// downloads. Pairs with <DownloadButton/>.
export function PreviewButton({
  url,
  children,
  className,
  disabled,
}: {
  url: string;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  if (disabled) {
    return (
      <button type="button" disabled className={className}>
        {children}
      </button>
    );
  }
  return (
    <a href={url} target="_blank" rel="noopener" className={className}>
      {children}
    </a>
  );
}

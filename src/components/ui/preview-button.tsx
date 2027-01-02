"use client";

import { useState } from "react";

// Opens a PDF/document URL in a new tab so the user can preview it inline
// before deciding to print or save. Unlike `<a target="_blank">`, this
// fetches the resource into a blob first so server-side errors (404, 500,
// "No students found", etc.) surface in the UI instead of leaving the new
// tab blank. Pairs with <DownloadButton/>.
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    // Open the tab SYNCHRONOUSLY inside the click handler. If we call
    // window.open() only after `await fetch(...)`, the user-activation has
    // already been spent, so browsers (notably Edge/Chrome) block the popup
    // and the preview comes up blank. We open about:blank now to keep the
    // gesture, then point it at the PDF once the blob is ready. (No "noopener"
    // — that makes window.open return null, leaving us no handle to navigate.)
    const win = window.open("about:blank", "_blank");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url);
      if (!res.ok) {
        let message = `Preview failed (${res.status}).`;
        try {
          const j = await res.json();
          if (j?.error) message = j.error;
        } catch {
          /* not JSON */
        }
        throw new Error(message);
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      if (win) {
        win.location.href = objectUrl;
      } else {
        // Popup was blocked entirely — fall back to the current tab so the
        // user still gets their card instead of nothing.
        window.location.href = objectUrl;
      }
      // Don't revoke immediately — give the tab time to load. A short timeout
      // keeps cleanup tidy without racing the navigation.
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch (e) {
      win?.close();
      setError(e instanceof Error ? e.message : "Preview failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={run}
        disabled={busy || disabled}
        className={className}
      >
        {busy ? "Opening…" : children}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}

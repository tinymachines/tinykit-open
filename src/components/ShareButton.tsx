// A page's Share button. One tap copies the link to what is on screen, with no panel in between: the copy is begun
// inside the tap and filled when the engine has made the vignette (lib/share copyShare, lib/copylater), under the
// kit's wait face, and the button then says "Link copied" with More ways to share beside it, which opens the share
// panel on the same link. Where the browser will not copy, the panel opens with the link selected, to be copied by
// hand. It reads the address bar at TAP time, deliberately: a link captured when the page rendered would share a view
// the reader has since changed. So a page that wants shareable views keeps its state in the address (the dex pages
// do: ?last=365&min=EF1). `url` shares a fixed link instead (a theme, an invite).
import { useState } from "react";
import { copyShare, openShare } from "../lib/share";
import { hereHref } from "../lib/vignette";
import { useCopy } from "../lib/copy";

export function ShareButton({ label, url, name }: { label?: string; url?: string; name?: string }) {
  const t = useCopy();
  const [state, setState] = useState<"idle" | "working" | "copied">("idle");
  function press() {
    const at = url ?? hereHref();
    setState("working");
    // no await before this: the tap is what lets the browser write to the clipboard
    void copyShare(at).then((r) => {
      setState(r.ok ? "copied" : "idle");
      if (!r.ok) openShare(at, name, { select: true });
    });
  }
  return (
    <span className="share-one">
      <button type="button" className="btn solid share-open" onClick={press} disabled={state === "working"} aria-busy={state === "working" || undefined}>{label ?? t("kit.share.button")}</button>
      <span className="share-one-said" role="status">{state === "copied" ? t("kit.share.linkCopied") : ""}</span>
      {state === "copied" && <button type="button" className="btn quiet share-more-ways" onClick={() => openShare(url ?? hereHref(), name)}>{t("kit.share.moreWays")}</button>}
    </span>
  );
}

// The kit's close button: a quiet square with a cross, 44px each way, named "Close" for a screen reader (or what
// `label` says: "Close the share panel"). The share panel uses it; an app's popover or sheet should too, rather than
// a cross of its own.
import { useCopy } from "../lib/copy";

export function CloseButton({ onClose, label, className }: { onClose: () => void; label?: string; className?: string }) {
  const t = useCopy();
  return (
    <button type="button" className={`btn quiet close${className ? ` ${className}` : ""}`} onClick={onClose} aria-label={label ?? t("kit.close")}>
      <span aria-hidden="true">✕</span>
    </button>
  );
}

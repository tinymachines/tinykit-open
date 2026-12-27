// "A new version is ready." Shown under the header once the service worker has downloaded an update.
// The reader picks the moment: Reload switches to it; otherwise it takes over next time the app opens.
import { applyUpdate, usePwa } from "../lib/pwa";
import { app } from "../app";
import { useCopy } from "../lib/copy";

export function UpdateBar() {
  const t = useCopy();
  const { waiting } = usePwa();
  if (!waiting) return null;
  return (
    <div className="update-bar" role="status">
      <p>{t("kit.app.update.ready", { name: app().name })}</p>
      <button type="button" className="btn" onClick={applyUpdate}>{t("kit.app.update.reload")}</button>
    </div>
  );
}

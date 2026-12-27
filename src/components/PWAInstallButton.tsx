/**
 * Install the app. Chrome and Android get the native prompt; iOS Safari gets the three steps;
 * an installed app gets a one-line confirmation. Kiosk vocabulary throughout.
 */
import { usePWAInstall } from "../hooks/usePWAInstall";
import { useCopy } from "../lib/copy";

export function PWAInstallButton() {
  const t = useCopy();
  const { isInstallable, isInstalled, isIOS, isIOSSafari, triggerInstall } = usePWAInstall();

  if (isInstalled) {
    return <p className="note install" id="installed">{t("kit.app.install.done")}</p>;
  }
  if (isIOSSafari) {
    return (
      <section className="sheet install">
        <h3>{t("kit.app.install.home")}</h3>
        <ol>
          <li>{t("kit.app.install.ios.shareBefore")}<b>{t("kit.app.install.ios.share")}</b>{t("kit.app.install.ios.shareAfter")}</li>
          <li>{t("kit.app.install.ios.addBefore")}<b>{t("kit.app.install.ios.add")}</b>{t("kit.app.install.ios.addAfter")}</li>
          <li>{t("kit.app.install.ios.confirmBefore")}<b>{t("kit.app.install.ios.confirm")}</b>{t("kit.app.install.ios.confirmAfter")}</li>
        </ol>
        <p className="note">{t("kit.app.install.ios.note")}</p>
      </section>
    );
  }
  if (isIOS) {
    return (
      <section className="sheet install">
        <h3>{t("kit.app.install.safari.title")}</h3>
        <p>{t("kit.app.install.safari.lede")}</p>
        <button type="button" className="btn quiet" onClick={() => navigator.clipboard?.writeText(window.location.href)}>{t("kit.app.install.safari.copy")}</button>
      </section>
    );
  }
  if (isInstallable) {
    return (
      <section className="sheet install">
        <h3>{t("kit.app.install.title")}</h3>
        <p>{t("kit.app.install.lede")}</p>
        <button type="button" className="btn" onClick={triggerInstall}>{t("kit.app.install.button")}</button>
      </section>
    );
  }
  return (
    <section className="sheet install">
      <h3>{t("kit.app.install.home")}</h3>
      <p className="note">{t("kit.app.install.other")}</p>
    </section>
  );
}

// say(): one short line that comes and goes ("Copied.", "Open sea that way"), a status a screen reader hears, never
// covering the page or taking a press (pointer-events: none), gone after `ms`. One at a time: a second say() replaces
// the first. Under the header, in the middle. From world (.w-toast), an app's "Copied." and an app's said line. The
// check reads .tc-toast[role=status].
let timer: ReturnType<typeof setTimeout> | undefined;

export function say(text: string, ms = 1400): void {
  let el = document.querySelector<HTMLElement>(".tc-toast");
  if (!el) {
    el = document.createElement("div");
    el.className = "tc-toast";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.dataset.on = "";
  clearTimeout(timer);
  timer = setTimeout(() => { if (el) delete el.dataset.on; }, ms);
}

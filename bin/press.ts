// A press as a reader makes it: the thing brought to the middle of the view first, then pressed.
//
// puppeteer's click scrolls only what is off the screen. A button that is on it as the page loaded, but under
// something fixed over the page's foot, is pressed where it sits, and the press lands on what covers it. An app, an
// 800 by 600 window: /app's Install button at y 493 to 537 and the app's dock from y 502, so kit check's boot step
// pressed the dock's Home tab and said the offer to install was not reached. A reader scrolls the button up first; so
// does this.
export interface Pressable {
  evaluate<A>(f: (a: A) => unknown, a: A): Promise<unknown>;
  click(selector: string): Promise<void>;
}
export async function pressCentred(page: Pressable, selector: string): Promise<void> {
  await page.evaluate((s: string) => { document.querySelector(s)?.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }); }, selector);
  await page.click(selector);
}

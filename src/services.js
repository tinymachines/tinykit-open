// @ts-check
// The services a page may ask besides its own host, each one's address in this one file. Every one is off: an app made
// with this kit asks nobody but its own host. An app that has such a service names it in its own config,
// `services: { cdn: "https://..." }` (src/app.ts), and names the host under `origins:` in its app.yaml.

/** @type {import("./services").Services} */
export const SERVICES = Object.freeze({
  // short links and a shared page's drawn card
  cdn: null,
  line: null,
  // a list of apps for the header's app pad, read once by kit check and kit card, never by a page
  fleet: null,
  // where a mark in the middle of the footer leads
  mark: null,
  // apps on the roller's Macros row (lib/menu), by their ids in the app list
  macros: Object.freeze([]),
  boot: false,
});

/** The services an app has: this file's, with what its config says in their place.
 *  @param {{ services?: import("./services").AppServices } | null | undefined} app
 *  @returns {import("./services").Services} */
export const servicesOf = (app) => ({ ...SERVICES, ...(app?.services ?? {}) });

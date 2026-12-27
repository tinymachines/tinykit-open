// Types for src/services.js, the services a page may ask besides its own host.
export interface Services {
  /** short links, vignettes, a shared page's drawn card and boot first's off switch: an origin, or null for none */
  readonly cdn: string | null;
  /** the boot line's gateway: an origin, or null */
  readonly line: string | null;
  /** the list of apps for the header's app pad, copied into the build: an address, or null */
  readonly fleet: string | null;
  /** where the footer's mark leads, or null for no mark */
  readonly mark: string | null;
  /** the apps on the roller's Macros row */
  readonly macros: readonly string[];
  /** boot first for an app that says nothing of it */
  readonly boot: boolean;
}
/** what an app may say of its own (`services` in src/app.config.ts); boot first and the Macros row have settings of their
 *  own there (`boot`, `menu.roller`) */
export type AppServices = Partial<Pick<Services, "cdn" | "line" | "fleet" | "mark">>;
export declare const SERVICES: Services;
export declare function servicesOf(app: { services?: AppServices } | null | undefined): Services;

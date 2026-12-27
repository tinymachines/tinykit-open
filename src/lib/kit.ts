// The kit an app is built on: the version of this package as the app has it installed, read from the kit's own
// package.json at the app's build (the footer says it beside the app's version).
import { version } from "../../package.json";

export const KIT_VERSION: string = version;

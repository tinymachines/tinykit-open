// Who is reading, as a source marked `members` needs to know it. This kit has no sign-in (lib/account), so every page and
// source is open to everyone, and `members` in a page file changes nothing.
export type Who = "wait" | "out" | "in" | "unknown" | "open";
export const whoOf = (): Who => "open";
export const useWho = (on: boolean): Who | "" => (on ? "open" : "");
export const useWhoId = (on: boolean): string => (on ? "" : "");

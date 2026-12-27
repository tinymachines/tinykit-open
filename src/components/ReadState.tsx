// What a page over its API shows where its data would be, for a read from hooks/useApi: SignInFirst when the route is
// members only and nobody is signed in (with `members`, what the account opens); Waiting while the first read is on
// its way or when it failed; Fetched when an earlier read is on the page and the latest failed; nothing once the data
// is here and fresh. From an app's LoadState and an app's Instead.
import type { Read } from "../hooks/useApi";
import { Fetched } from "./Fetched";
import { Waiting } from "./Waiting";

export function ReadState<T>({ read, what }: { read: Read<T>; what: string }) {
  if (!read.got) return <Waiting err={read.err} what={what} />;
  return read.err ? <Fetched at={read.got.at} failed={read.err} /> : null;
}

// The numbers a page file's timer and feed are held to, where both the compiler's reader and the page read them. This
// file imports nothing.

/** the least a source may wait between its reads, in seconds: a page file that says less is refused when it is read */
export const EVERY_LEAST = 5;
/** how many items a feed keeps unless the page file says, the most it may say, and the longest message it reads */
export const FEED_KEEP = 50, FEED_KEEP_MOST = 500, FEED_MAX = 65_536;
/** a feed's keep-alive (its `ping`): the fewest and the most seconds between two, and the longest word it may send */
export const PING_LEAST = 10, PING_MOST = 300, PING_LONGEST = 128;
/** A keep-alive's word as a page file may write it: printable ASCII, 1 to 128 characters, and no "{$", so nobody
 *  reads it as a place a value goes. It is sent as it is written. */
export const pingWord = (v: unknown): v is string => typeof v === "string" && v.length >= 1 && v.length <= PING_LONGEST && /^[\x20-\x7e]+$/.test(v) && !v.includes("{$");

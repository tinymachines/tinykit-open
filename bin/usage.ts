// What each `kit` command takes, held before any of them starts. `kit deploy --help` deployed for real: a flag no
// command knew was passed over in silence, so a typed-wrong --dry-run published too. Now --help and -h print the
// command's own lines of bin/kit.ts's header and nothing runs, and a flag or a word a command does not take is
// refused by name before anything runs.

export interface Takes {
  /** flags that stand alone */
  flags?: string[];
  /** flags followed by a value */
  values?: string[];
  /** the most words it takes beside its flags; none unless said */
  words?: number;
}

/** every command of bin/kit.ts's switch, with everything it reads */
export const COMMANDS: Record<string, Takes> = {
  serve: { values: ["--port", "--proxy"], words: 1 },
  check: { values: ["--proxy", "--steps"] },
  glossary: { flags: ["--check"], words: 1 },
  gen: { flags: ["--check"] },
  pick: { flags: ["--json", "--list", "--primer"], values: ["--count", "--fields"], words: 1 },
  card: {},
  copy: { flags: ["--carry", "--write"], values: ["--missing"] },
  plan: { values: ["--width", "--theme", "--out"], words: 1 },
  commit: { flags: ["--recheck"], values: ["-m", "-F"], words: Infinity },
};

/** The header's lines for one command, or all of them: its own `kit <cmd>` lines and what is said under each. */
export function helpText(source: string, cmd?: string): string {
  const head = source.split("\n").slice(1);
  const lines = head.slice(0, head.findIndex((l) => !l.startsWith("//"))).map((l) => l.slice(3));
  if (!cmd) return lines.join("\n");
  const out: string[] = [];
  let mine = false;
  for (const l of lines) {
    const m = l.match(/^ {2}kit ([a-z]+)\b/);
    if (m) mine = m[1] === cmd;
    else if (!l.trim()) mine = false;
    if (mine) out.push(l);
  }
  return out.join("\n");
}

export type Asked = { run: string; args: string[] } | { help: string | null } | { wrong: string };

/** What was asked for: a command to run with its arguments, help (of one command, or null for all), or what is wrong
 *  with it, in words. A value is never read as a flag, so a commit message may be "--help". */
export function asked(argv: readonly string[]): Asked {
  const [cmd, ...rest] = argv;
  if (cmd === undefined || cmd === "--help" || cmd === "-h" || (cmd === "help" && !rest.length)) return { help: null };
  if (cmd === "help") return Object.hasOwn(COMMANDS, rest[0]!) ? { help: rest[0]! } : { wrong: `there is no command ${rest[0]}. There are: ${Object.keys(COMMANDS).join(", ")}` };
  const takes = Object.hasOwn(COMMANDS, cmd) ? COMMANDS[cmd]! : null;
  if (!takes) return { wrong: `there is no command ${cmd}. There are: ${Object.keys(COMMANDS).join(", ")}. kit --help says what each does` };
  const { flags = [], values = [], words = 0 } = takes, all = [...flags, ...values];
  const args: string[] = [], strange: string[] = [], extra: string[] = [], bare: string[] = [];
  let n = 0;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!;
    if (a === "--") {
      if (cmd !== "commit") continue;                                       // `bun run deploy -- --dry-run`, as npm has it
      args.push(...rest.slice(i)); n += rest.length - i - 1; break;         // after it, only paths
    }
    if (a === "--help" || a === "-h") return { help: cmd };
    if (values.includes(a)) {
      const v = rest[i + 1];
      if (v === undefined || (a !== "-m" && v.startsWith("-"))) { if (v === "--help" || v === "-h") return { help: cmd }; bare.push(a); continue; }
      args.push(a, v); i++;
    } else if (flags.includes(a)) args.push(a);
    else if (a.startsWith("-")) strange.push(a);
    else { args.push(a); if (++n > words) extra.push(a); }
  }
  const why = [
    ...strange.map((a) => `it has no flag ${a}`),
    ...bare.map((a) => `${a} needs a value`),
    ...(extra.length ? [`it takes ${words ? `at most ${words} word${words === 1 ? "" : "s"}` : "no words"} beside its flags, and was given ${extra.join(" ")}`] : []),
  ];
  if (why.length) return { wrong: `${cmd}: ${why.join("; ")}. ${all.length ? `Its flags: ${all.join(", ")}` : "It has no flags"}. Nothing was run; kit ${cmd} --help says what it does` };
  return { run: cmd, args };
}

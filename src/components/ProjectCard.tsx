// How a project is doing, in one card: its mark and name, its state in a word, what it is for, the one thing running
// and how far it has got, the last thing it finished, and the way to its own page. What more it holds (a TimelineBar)
// stands before that way on.
//
//   <ProjectCard name="myapp" mark="/apps/myapp.svg" state="live" word="running"
//     now={{ title: "Training", n: 40, of: 100 }} last={{ title: "Scored", at: "2026-12-24T10:00:00Z" }} href="/live" />
import type { ReactNode } from "react";
import { ago } from "../lib/ago";
import { useCopy } from "../lib/copy";
import { onLink } from "../lib/router";
import { AppPlate } from "./AppPlate";
import { HealthTag, type Health } from "./HealthTag";
import { Progress } from "./Meter";

export function ProjectCard({ name, mark, state, word, about, now, last, href, children }: {
  name: string;
  /** its picture, an address of this site */
  mark?: string;
  state: Health;
  /** the state in the app's own word: "running", "waiting" */
  word?: string;
  /** what it is for, two or three sentences */
  about?: ReactNode;
  /** what is running; the card says nothing is when there is none */
  now?: { title: string; n?: number; of?: number; line?: string };
  /** the last thing it finished */
  last?: { title: string; at?: string; failed?: boolean };
  /** its own page */
  href?: string;
  children?: ReactNode;
}) {
  const t = useCopy();
  const far = now?.of && now.of > 0 && now.n != null ? { percent: (100 * now.n) / now.of, said: t("kit.project.far", { n: now.n.toLocaleString(), of: now.of.toLocaleString() }) } : null;
  const when = last?.at && Number.isFinite(Date.parse(last.at)) ? ago(last.at) : "";
  return (
    <article className="tc-project" data-k="project-card" data-state={state} aria-label={name}>
      <h3>{mark ? <AppPlate logo={mark} size={32} /> : null}<span>{name}</span><HealthTag state={state} small>{word || undefined}</HealthTag></h3>
      {about ? <p>{about}</p> : null}
      <div data-k="project-now">
        <p className="tc-project-k">{t("kit.project.now")}</p>
        {now?.title ? <><p><b>{now.title}</b></p>{far ? <Progress percent={far.percent} label={`${now.title}: ${far.said}`} /> : null}{far || now.line ? <p className="note">{[far?.said, now.line].filter(Boolean).join(" · ")}</p> : null}</>
          : <p className="note">{t("kit.project.nothing")}</p>}
      </div>
      {last?.title ? <div data-k="project-last"><p className="tc-project-k">{t("kit.project.last")}{when ? ` · ${when}` : ""}</p><p>{last.failed ? <><b>✕ {t("kit.project.failed")}</b> </> : null}{last.title}</p></div> : null}
      {children}
      {href ? <p className="tc-project-way"><a href={href} onClick={href.startsWith("/") ? onLink : undefined}>{t("kit.project.open", { name })}</a></p> : null}
    </article>
  );
}

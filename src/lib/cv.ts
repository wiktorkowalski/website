import { getCollection } from "astro:content";
import { endOf, parseYm, ym } from "./timeline";

export interface CvEntry {
  id: string;
  kind: "job" | "school";
  /** "2021-02–2021-12" */
  when: string;
  /** Log level: RUN (current job), INFO (past job), EDU. */
  lvl: "RUN" | "INFO" | "EDU";
  run: boolean;
  what: string;
  /** Short label for the tape segment. */
  short: string;
  notes: string[];
  /** Months, see timeline.ts. `end` is exclusive. */
  start: number;
  end: number;
}

export interface Cert {
  name: string;
  year?: string;
  url?: string;
}

export interface Cv {
  /** Newest first. */
  log: CvEntry[];
  certs: Cert[];
  /** The tape runs from January of the first year to the end of the current month. */
  axis: { start: number; end: number; years: number[] };
}

const when = (e: { from: string; to?: string }) =>
  !e.to ? `${e.from}–now` : e.to === e.from ? e.from : `${e.from}–${e.to}`;

export async function getCv(now = new Date()): Promise<Cv> {
  const cv = await getCollection("cv");
  const nowEnd = ym(now.getFullYear(), now.getMonth() + 1) + 1;
  const sortKey = new Map<CvEntry, string>();
  const log: CvEntry[] = [];
  const certs: Cert[] = [];

  for (const { id, data: e } of cv) {
    if (e.kind === "cert") {
      certs.push({ name: e.name, year: e.year, url: e.url });
      continue;
    }
    const start = parseYm(e.from);
    const entry: CvEntry = {
      id,
      kind: e.kind,
      when: when(e),
      lvl: e.kind === "school" ? "EDU" : e.to ? "INFO" : "RUN",
      run: e.kind === "job" && !e.to,
      what: e.kind === "job" ? `${e.role} @ ${e.company}` : `${e.degree}, ${e.school}`,
      short: e.kind === "job" ? e.company : e.degree,
      notes: e.kind === "job" ? e.notes : [],
      start,
      end: Math.max(start + 1, e.to ? endOf(e.to) : nowEnd),
    };
    sortKey.set(entry, e.from);
    log.push(entry);
  }
  log.sort((a, b) => sortKey.get(b)!.localeCompare(sortKey.get(a)!));

  const firstYear = Math.floor(Math.min(nowEnd - 1, ...log.map((l) => l.start)) / 12);
  const years: number[] = [];
  for (let y = firstYear; ym(y, 1) < nowEnd; y++) years.push(y);
  return { log, certs, axis: { start: ym(firstYear, 1), end: nowEnd, years } };
}

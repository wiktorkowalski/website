// Shapes shared between the build (Astro frontmatter) and the browser scripts.

export interface TermProject {
  id: string;
  /** "srv-01" */
  no: string;
  title: string;
  summary: string;
  stack: string[];
  status: string;
  repo?: string;
  url?: string;
  /** Raw Markdown body, what `cat projects/<id>.md` prints. */
  body: string;
}

export interface TermCv {
  kind: "job" | "school";
  when: string;
  lvl: string;
  run: boolean;
  what: string;
  notes: string[];
  start: number;
  end: number;
}

export interface TermData {
  projects: TermProject[];
  cv: TermCv[];
  certs: { name: string; url?: string }[];
  axis: { start: number; end: number };
  stack: string[];
  posts: { title: string; url: string; date: string }[];
  email: string;
  blog: string;
  repo: string;
  socials: { href: string; label: string }[];
}

/** One recorded stretch on the tape. Months are relative to the start of the tape. */
export interface TapeSeg {
  kind: "job" | "school";
  what: string;
  from: number;
  to: number;
}

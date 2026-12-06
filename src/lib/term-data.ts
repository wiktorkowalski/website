import { getCollection } from "astro:content";
import { SITE, SOCIALS } from "../consts";
import { getCv } from "./cv";
import { getPosts } from "./posts";
import { getServers } from "./servers";
import type { TermData } from "./rack-types";

/** Everything the KVM console can print, collected once at build time. */
export async function getTermData(): Promise<TermData> {
  const [servers, cv, stack, posts] = await Promise.all([
    getServers(),
    getCv(),
    getCollection("stack"),
    getPosts(5),
  ]);
  return {
    projects: servers.map(({ p, no }) => ({
      id: p.id,
      no: no.toLowerCase(),
      title: p.data.title,
      summary: p.data.summary,
      stack: p.data.stack,
      status: p.data.status,
      repo: p.data.repo,
      url: p.data.url,
      body: (p.body ?? "").trim(),
    })),
    cv: cv.log.map(({ kind, when, lvl, run, what, notes, start, end }) => ({
      kind,
      when,
      lvl,
      run,
      what,
      notes,
      start,
      end,
    })),
    certs: cv.certs.map(({ name, url }) => ({ name, url })),
    axis: { start: cv.axis.start, end: cv.axis.end },
    stack: stack.flatMap((s) => s.data.items),
    posts: posts.map((p) => ({ title: p.title, url: p.url, date: p.date.toISOString().slice(0, 10) })),
    email: SITE.email,
    blog: SITE.blog,
    repo: SITE.repo,
    socials: SOCIALS,
  };
}

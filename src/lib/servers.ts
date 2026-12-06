import { getCollection, type CollectionEntry } from "astro:content";

export interface Server {
  p: CollectionEntry<"projects">;
  /** Plate on the front panel: SRV-01, SRV-02… in rack order. */
  no: string;
}

/** Mounted projects, top of the rack first. */
export async function getServers(): Promise<Server[]> {
  const projects = (await getCollection("projects", (p) => !p.data.hidden)).sort(
    (a, b) => a.data.order - b.data.order,
  );
  return projects.map((p, i) => ({ p, no: `SRV-${String(i + 1).padStart(2, "0")}` }));
}

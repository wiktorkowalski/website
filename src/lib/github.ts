// Live repository numbers for the status panel of a slid-out server.
// Public, unauthenticated GitHub API straight from the visitor's browser: 60 requests an hour
// per address, three per repository, cached for the tab's lifetime. Any failure (private or
// renamed repository, rate limit, offline) rejects and the panel keeps its static rows.

export interface RepoInfo {
  pushedAt?: string;
  /** Largest first, as a share of all code in the repository. */
  languages: { name: string; share: number }[];
  /** Newest first. */
  commits: { date: string; message: string; url: string }[];
}

interface ApiCommit {
  html_url: string;
  commit: { message: string; author?: { date?: string }; committer?: { date?: string } };
}

const API = "https://api.github.com/repos/";

async function get<T>(path: string): Promise<T> {
  const res = await fetch(API + path, { headers: { Accept: "application/vnd.github+json" } });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  return res.json();
}

export async function loadRepo(repo: string): Promise<RepoInfo> {
  const key = `repo:${repo}`;
  try {
    const cached = sessionStorage.getItem(key);
    if (cached) return JSON.parse(cached);
  } catch {
    // Storage can be blocked; the answer is just not cached then.
  }

  const [meta, bytes, commits] = await Promise.all([
    get<{ pushed_at?: string }>(repo),
    get<Record<string, number>>(`${repo}/languages`).catch((): Record<string, number> => ({})),
    get<ApiCommit[]>(`${repo}/commits?per_page=3`).catch((): ApiCommit[] => []),
  ]);
  const total = Object.values(bytes).reduce((sum, n) => sum + n, 0);
  const info: RepoInfo = {
    pushedAt: meta.pushed_at,
    languages: Object.entries(bytes)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 4)
      .map(([name, n]) => ({ name, share: n / total })),
    commits: commits.map((c) => ({
      date: c.commit.author?.date ?? c.commit.committer?.date ?? "",
      message: c.commit.message.split("\n")[0],
      url: c.html_url,
    })),
  };

  try {
    sessionStorage.setItem(key, JSON.stringify(info));
  } catch {
    // Same as above.
  }
  return info;
}

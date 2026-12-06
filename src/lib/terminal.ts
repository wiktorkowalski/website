// The KVM console: a small shell over the site's own content.
// Everything it prints comes from the JSON the build embedded next to the screen, and a few
// commands drive other devices in the rack through rack-bus.

import { calm, send } from "./rack-bus";
import { fmtSpan, fmtYm, parseYm, ym } from "./timeline";
import type { TermData, TermProject } from "./rack-types";

type Kid = Node | string | false | null | undefined;
/** May return a promise (reboot takes its time); any other return value is ignored. */
type Command = (args: string[], rest: string) => unknown;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", ...kids: Kid[]) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  n.append(...kids.filter((k): k is Node | string => Boolean(k)));
  return n;
}

function link(href: string, text: string) {
  const a = el("a", "", text);
  a.href = href;
  return a;
}

/** A command the visitor can click instead of typing. */
function run(cmd: string, text = cmd) {
  const b = el("button", "t-run", text);
  b.type = "button";
  b.dataset.run = cmd;
  return b;
}

/** A command that still needs an argument: clicking puts it on the prompt. */
function fill(cmd: string, text: string) {
  const b = el("button", "t-run", text);
  b.type = "button";
  b.dataset.fill = cmd;
  return b;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const bare = (s: string) => s.replace(/^https?:\/\//, "").replace(/\/$/, "");

export function mountTerminal(root: HTMLElement) {
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const data: TermData = JSON.parse($("[data-term-data]").textContent ?? "{}");
  const tty = $("[data-tty]");
  const boot = $("[data-boot]");
  const out = $("[data-out]");
  const form = $<HTMLFormElement>("[data-form]");
  const input = $<HTMLInputElement>("[data-in]");
  const name = $("h1").textContent?.trim() ?? "";
  const role = $("[data-role]").textContent?.trim() ?? "";
  const about = $("[data-about]").textContent?.replace(/\s+/g, " ").trim() ?? "";

  const history: string[] = [];
  let at = 0;

  const prompt = () => $("[data-prompt]").cloneNode(true);
  const print = (...kids: Kid[]) => out.appendChild(el("div", "t-o", ...kids));
  const hint = (...kids: Kid[]) => el("div", "t-hint", ...kids);
  /** An error, optionally followed by a way out on the same line. */
  const fail = (msg: string, ...tip: Kid[]) =>
    print(el("span", "t-err", msg), tip.length > 0 && el("span", "t-dim", " · ", ...tip));

  function photo() {
    const fig = $("[data-pic]").cloneNode(true) as HTMLElement;
    fig.classList.remove("color");
    fig.querySelector("[data-pic-toggle]")?.setAttribute("aria-pressed", "false");
    return fig;
  }

  // ── files ────────────────────────────────────────────────────────────────────────────────

  const norm = (path: string) =>
    path
      .toLowerCase()
      .replace(/^(\.\/|~\/|\/home\/wiktor\/)/, "")
      .replace(/\/$/, "");

  function readme(p: TermProject) {
    print(
      el("div", "t-h", `# ${p.title}`),
      el("div", "", p.summary),
      p.body && el("div", "t-gap", p.body),
      el(
        "div",
        "t-gap t-dim",
        `stack: ${p.stack.join(", ")}${p.status === "active" ? "" : ` · ${p.status}`}`,
      ),
      el(
        "div",
        "t-row",
        run(`open ${p.no}`),
        p.url && link(p.url, "live ↗"),
        p.repo && link(p.repo, "source ↗"),
      ),
    );
  }

  const files: Record<string, () => void> = {
    "about.md": () => print($("[data-about]").cloneNode(true)),
    "contact.txt": () => C.contact([], ""),
    "cv.yaml": () => C.cv([], ""),
    "profile.jpg": () => print(photo()),
    role: () => print(role),
    "stack.yaml": () => C.stack([], ""),
  };
  for (const p of data.projects) files[`projects/${p.id}.md`] = () => readme(p);
  const rootFiles = Object.keys(files).filter((f) => !f.includes("/"));
  const projectFiles = Object.keys(files).filter((f) => f.startsWith("projects/"));

  // ── lookups ──────────────────────────────────────────────────────────────────────────────

  function findServer(q: string) {
    const n = /^\d+$/.test(q) ? `srv-${q.padStart(2, "0")}` : q;
    const t = (p: TermProject) => p.title.toLowerCase();
    const tests: ((p: TermProject) => boolean)[] = [
      (p) => p.no === n || p.id === q || t(p) === q,
      (p) => p.id.startsWith(q) || t(p).startsWith(q),
      (p) => p.id.includes(q) || t(p).includes(q),
    ];
    for (const test of tests) {
      const hit = data.projects.find(test);
      if (hit) return hit;
    }
  }

  const nowMonth = () => {
    const d = new Date();
    return ym(d.getFullYear(), d.getMonth() + 1);
  };

  // ── commands ─────────────────────────────────────────────────────────────────────────────

  const C: Record<string, Command> = {};
  const def = (names: string, fn: Command) => names.split(" ").forEach((n) => (C[n] = fn));

  def("help ?", () => {
    const rows: [Node, string][] = [
      [run("whoami"), "who runs this rack"],
      [run("projects"), "list the servers"],
      [fill("open ", "open <name>"), "slide a server out"],
      [run("cv"), "experience log"],
      [fill("seek ", "seek <year>"), "wind the tape"],
      [run("stack"), "what is patched in"],
      [fill("grep ", "grep <word>"), "search this site"],
      [run("blog"), "latest posts"],
      [run("contact"), "mail and socials"],
      [run("ls"), "list the files"],
      [fill("cat ", "cat <file>"), "print one"],
      [run("clear"), "wipe the screen"],
    ];
    const grid = el("div", "t-grid");
    for (const [cmd, what] of rows) grid.append(cmd, el("span", "t-dim", what));
    print(grid, hint("Pick a command or type it. Tab completes, ↑ ↓ recall."));
  });

  def("whoami id", () =>
    print(el("div", "t-card", photo(), el("div", "", el("div", "t-name", name), el("div", "", role)))),
  );

  def("ls ll dir", (args) => {
    const path = norm(args.find((a) => !a.startsWith("-")) ?? "");
    const row = el("div", "t-row");
    if (["", ".", "~"].includes(path)) {
      row.append(run("ls projects", "projects/"), ...rootFiles.map((f) => run(`cat ${f}`, f)));
    } else if (path === "projects") {
      row.append(...projectFiles.map((f) => run(`cat ${f}`, f.slice("projects/".length))));
    } else if (files[path]) {
      row.append(run(`cat ${path}`, path));
    } else {
      return fail(`ls: cannot access '${path}': No such file or directory`, "try ", run("ls"));
    }
    print(row);
  });

  def("cat less more head tail bat", (args) => {
    const paths = args.filter((a) => !a.startsWith("-"));
    if (!paths.length) return fail("cat: missing file operand", "try ", run("ls"));
    for (const raw of paths) {
      const path = norm(raw);
      const hit = files[path] ?? files[`projects/${path}`] ?? files[`projects/${path}.md`];
      if (hit) hit();
      else if (path === "projects") fail(`cat: ${raw}: Is a directory`, "try ", run("ls projects"));
      else fail(`cat: ${raw}: No such file or directory`, "try ", run("ls"));
    }
  });

  def("projects servers", () => {
    const grid = el("div", "t-grid t-3");
    for (const p of data.projects) {
      grid.append(
        run(`open ${p.no}`, p.no.toUpperCase()),
        el("span", "", p.title),
        el("span", "t-dim", p.stack.join(" · ")),
      );
    }
    print(grid, hint("Type ", fill("open ", "open <name>"), " or pick a plate to slide that server out."));
  });

  def("open ssh", (args) => {
    const q = args.join(" ").toLowerCase();
    if (!q) return fail("usage: open <name>", "names are in ", run("projects"));
    const p = findServer(q);
    if (!p) return fail(`open: ${q}: no such server`, "names are in ", run("projects"));
    send("rack:server", { id: p.id, open: true, reveal: true });
    print(`${p.no}: rails unlocked, sliding out ↓`);
  });

  def("close", (args) => {
    const q = args.join(" ").toLowerCase();
    if (!q || q === "all") {
      send("rack:server", { id: "all", open: false });
      return print("all servers pushed back in");
    }
    const p = findServer(q);
    if (!p) return fail(`close: ${q}: no such server`, "names are in ", run("projects"));
    send("rack:server", { id: p.id, open: false });
    print(`${p.no}: pushed back in`);
  });

  def("cv log experience", () => {
    const grid = el("div", "t-grid t-stack");
    for (const e of data.cv) {
      grid.append(
        run(`seek ${fmtYm(e.start)}`, e.when),
        el(
          "span",
          "",
          el("b", e.run ? "t-amber" : "t-led", e.lvl),
          `  ${e.what}`,
          ...e.notes.map((n) => el("span", "t-note", n)),
        ),
      );
    }
    for (const c of data.certs) {
      grid.append(el("span", "t-dim", "certificate"), c.url ? link(c.url, c.name) : el("span", "", c.name));
    }
    print(grid, hint("Type ", fill("seek ", "seek <year>"), " or pick a date to wind the tape there."));
  });

  def("seek tape", (args) => {
    const a = (args[0] ?? "").toLowerCase();
    const first = data.axis.start;
    const last = data.axis.end - 1;
    let t: number;
    if (["now", "end", "today"].includes(a)) t = last;
    else if (["start", "begin", "0"].includes(a)) t = first;
    else if (/^\d{4}(-(0?[1-9]|1[0-2]))?$/.test(a)) t = parseYm(a);
    else return fail("usage: seek <year | yyyy-mm | now | start>");
    if (t < first || t > last) {
      const year = (m: number) => Math.floor(m / 12);
      return fail(`seek: the tape runs from ${year(first)} to ${year(last)}`);
    }
    send("rack:seek", { to: t, reveal: true });
    const on = data.cv.filter((e) => e.start <= t && t < e.end);
    print(
      `tape: head at ${fmtYm(t)} ↓`,
      ...(on.length
        ? on.map((e) => el("div", "", el("b", e.run ? "t-amber" : "t-led", e.lvl), `  ${e.what}`))
        : [" (blank tape)"]),
    );
  });

  def("stack skills", () => {
    print(
      el("div", "t-row", ...data.stack.map((s) => run(`grep ${s}`, s))),
      hint("Pick one to see where it shows up."),
    );
  });

  def("grep rg ag search find", (args) => {
    const q = args
      .filter((a) => !a.startsWith("-") && a !== ".")
      .join(" ")
      .replace(/^["']|["']$/g, "")
      .toLowerCase();
    if (!q) return fail("usage: grep <word>");

    // Where a line lives, as something to click: the server, the tape, the post.
    const corpus: [where: () => Node, line: string][] = [];
    for (const p of data.projects) {
      const lines = [p.title, p.summary, ...p.body.split("\n"), `stack: ${p.stack.join(", ")}`];
      for (const line of lines) corpus.push([() => run(`open ${p.no}`, p.no.toUpperCase()), line]);
    }
    for (const e of data.cv) {
      for (const line of [`${e.when}  ${e.what}`, ...e.notes]) {
        corpus.push([() => run(`seek ${fmtYm(e.start)}`, "cv"), line]);
      }
    }
    for (const c of data.certs) corpus.push([() => run("cv"), c.name]);
    corpus.push([() => run("stack"), data.stack.join(", ")]);
    corpus.push([() => run("cat about.md", "about"), about]);
    corpus.push([() => run("cat role", "role"), role]);
    for (const post of data.posts) corpus.push([() => link(post.url, "blog ↗"), post.title]);

    const hits = corpus.filter(([, line]) => line.toLowerCase().includes(q));
    if (!hits.length) return fail(`grep: nothing matches "${q}"`);
    const grid = el("div", "t-grid");
    for (const [where, line] of hits.slice(0, 24)) {
      const i = line.toLowerCase().indexOf(q);
      grid.append(
        where(),
        el(
          "span",
          "",
          line.slice(0, i),
          el("mark", "", line.slice(i, i + q.length)),
          line.slice(i + q.length),
        ),
      );
    }
    print(grid, hits.length > 24 && hint(`…and ${hits.length - 24} more lines`));
  });

  def("blog posts", () => {
    const grid = el("div", "t-grid t-stack");
    for (const p of data.posts) grid.append(el("span", "t-dim", p.date), link(p.url, p.title));
    print(data.posts.length > 0 && grid, hint(link(data.blog, `all posts on ${bare(data.blog)} ↗`)));
  });

  def("contact mail email", () => {
    const grid = el("div", "t-grid t-stack");
    grid.append(el("span", "t-dim", "mail"), link(`mailto:${data.email}`, data.email));
    for (const s of data.socials)
      grid.append(el("span", "t-dim", s.label.toLowerCase()), link(s.href, bare(s.href)));
    print(grid);
  });

  def("history", () => print(history.map((h, i) => `${String(i + 1).padStart(3)}  ${h}`).join("\n")));

  def("clear cls", () => {
    boot.hidden = true;
    out.replaceChildren();
  });

  def("date", () => print(new Date().toString()));
  def("pwd", () => print("/home/wiktor"));
  def("echo", (_, rest) => print(rest));
  def("uname", () => print("RackOS 42U · Astro, static · Cloudflare Workers"));
  def("hostname", () => print("rack-01"));

  def("uptime", () => {
    const first = Math.min(...data.cv.filter((e) => e.kind === "job").map((e) => e.start));
    if (!Number.isFinite(first)) return print("up for a while");
    print(`up ${fmtSpan(nowMonth() - first)}, shipping software since ${fmtYm(first)}`);
  });

  def("sudo su doas", () => fail("wiktor is not in the sudoers file. This incident will be reported."));
  def("rm mv cp touch mkdir chmod chown", (_, rest) =>
    fail(`${rest ? "cannot do that" : "missing operand"}: read-only file system (it is a static site)`),
  );
  def("vim vi nvim nano emacs code", () =>
    print("No editor on a KVM console. The content lives in git: ", link(data.repo, `${bare(data.repo)} ↗`)),
  );
  def("cd", () => print("Restricted shell, no cd. Everything is one ", run("ls"), " away."));
  def("man", (args) =>
    print(`No manual entry${args[0] ? ` for ${args[0]}` : ""}. There is `, run("help"), "."),
  );
  def("exit logout quit", () => print("This is the only console in the rack. You stay logged in."));

  def("reboot", async () => {
    boot.hidden = true;
    out.replaceChildren();
    const pad = (s: string) => `${s} `.padEnd(34, ".");
    const lines = [
      "RACK-01 BIOS 42.0",
      `${pad("POST")} OK`,
      `${pad(`/projects  ${data.projects.length} servers`)} OK`,
      `${pad(`/cv        tape, ${data.cv.length} records`)} OK`,
      `${pad(`/blog      ${data.posts.length} posts on the NAS`)} OK`,
      "login: wiktor (automatic)",
    ];
    for (const line of lines) {
      print(line);
      settle();
      if (!calm()) await sleep(160);
    }
    if (!calm()) await sleep(350);
    out.replaceChildren();
    boot.hidden = false;
  });

  // ── the screen ───────────────────────────────────────────────────────────────────────────

  /** Once the visitor starts typing, the screen keeps its size and scrolls like a real one. */
  function lock() {
    if (tty.style.maxHeight) return;
    const h = tty.offsetHeight;
    tty.style.minHeight = `${h}px`;
    tty.style.maxHeight = `${Math.max(h, Math.min(innerHeight * 0.7, 560))}px`;
  }

  /** Scroll to the end, but never push the command that was just run off the top. */
  function settle(from?: HTMLElement) {
    while (out.childElementCount > 240) out.firstElementChild!.remove();
    const end = tty.scrollHeight - tty.clientHeight;
    tty.scrollTop = from ? Math.min(end, from.offsetTop - 12) : end;
    edges();
  }

  /** The edge of the screen that has more lines behind it fades out. */
  function edges() {
    const pad = 18; // the screen's own padding: while only that is out of view, nothing is cut
    tty.classList.toggle("above", tty.scrollTop > pad);
    tty.classList.toggle("below", tty.scrollHeight - tty.clientHeight - tty.scrollTop > pad);
  }
  tty.addEventListener("scroll", edges, { passive: true });

  let quiet = 0;
  function blink() {
    root.classList.add("busy");
    clearTimeout(quiet);
    quiet = window.setTimeout(() => root.classList.remove("busy"), 220);
  }

  async function exec(raw: string) {
    // "!!" is the previous command again, as in bash.
    const line = raw.trim() === "!!" && history.length ? history.at(-1)! : raw.trim();
    lock();
    const echoed = out.appendChild(el("div", "t-ln", prompt(), " ", line));
    input.value = "";
    if (line) {
      if (history.at(-1) !== line) history.push(line);
      at = history.length;
      const [first, ...args] = line.split(/\s+/);
      const cmd = C[first.toLowerCase()];
      if (cmd) await cmd(args, line.slice(first.length).trim());
      else fail(`bash: ${first}: command not found`, "try ", run("help"));
      blink();
    }
    settle(out.contains(echoed) ? echoed : undefined);
  }

  /** The hardware keys type their command, so the visitor learns what to type. */
  let queue = Promise.resolve();
  function type(cmd: string) {
    queue = queue.then(async () => {
      if (!calm()) {
        lock();
        settle();
        input.value = "";
        for (const ch of cmd) {
          input.value += ch;
          await sleep(26);
        }
        await sleep(110);
      }
      await exec(cmd);
    });
  }

  // ── completion ───────────────────────────────────────────────────────────────────────────

  function pool(cmd: string): string[] {
    const servers = data.projects.flatMap((p) => [p.no, p.id]);
    const years = [];
    for (let y = Math.floor(data.axis.start / 12); y <= Math.floor((data.axis.end - 1) / 12); y++)
      years.push(`${y}`);
    switch (cmd) {
      case "cat":
        return [...rootFiles, ...projectFiles];
      case "ls":
        return ["projects"];
      case "open":
      case "ssh":
      case "close":
        return servers;
      case "seek":
        return [...years, "now", "start"];
      case "grep":
        return data.stack;
      case "man":
        return Object.keys(C);
      default:
        return [];
    }
  }

  function complete() {
    const value = input.value.replace(/^\s+/, "");
    const cut = value.lastIndexOf(" ") + 1;
    const head = value.slice(0, cut);
    const word = value.slice(cut).toLowerCase();
    const options = (cut ? pool(head.trim().split(/\s+/)[0].toLowerCase()) : Object.keys(C).sort()).filter(
      (o) => o.toLowerCase().startsWith(word),
    );
    if (!options.length) return;
    if (options.length === 1) {
      input.value = `${head}${options[0]}${cut ? "" : " "}`;
      return;
    }
    let common = options[0];
    for (const o of options)
      while (!o.toLowerCase().startsWith(common.toLowerCase())) common = common.slice(0, -1);
    if (common.length > word.length) {
      input.value = head + common;
      return;
    }
    lock();
    out.append(el("div", "t-ln", prompt(), " ", value), el("div", "t-o t-dim", options.join("  ")));
    settle();
  }

  // ── wiring ───────────────────────────────────────────────────────────────────────────────

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const line = input.value;
    queue = queue.then(() => exec(line));
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      if (!history.length) return;
      e.preventDefault();
      at = Math.max(0, Math.min(history.length, at + (e.key === "ArrowUp" ? -1 : 1)));
      input.value = history[at] ?? "";
      requestAnimationFrame(() => input.setSelectionRange(input.value.length, input.value.length));
    } else if (e.key === "Tab" && !e.shiftKey && input.value.trim()) {
      // With an empty prompt Tab still moves focus, so the keyboard is never trapped here.
      e.preventDefault();
      complete();
    } else if (e.key === "Escape") {
      input.value = "";
    } else if (e.ctrlKey && e.key.toLowerCase() === "l") {
      e.preventDefault();
      C.clear([], "");
    } else if (
      e.ctrlKey &&
      e.key.toLowerCase() === "c" &&
      input.selectionStart === input.selectionEnd &&
      !getSelection()?.toString()
    ) {
      // With text selected, on the prompt or on the screen, Ctrl+C is just copy.
      lock();
      out.append(el("div", "t-ln", prompt(), " ", `${input.value}^C`));
      input.value = "";
      settle();
    }
  });

  root.addEventListener("click", (e) => {
    const target = e.target as HTMLElement;

    const key = target.closest<HTMLElement>("[data-key]");
    if (key) return type(key.dataset.key!);

    const btn = target.closest<HTMLElement>("[data-run], [data-fill]");
    if (btn?.dataset.run) {
      const line = btn.dataset.run;
      queue = queue.then(() => exec(line));
      return;
    }
    if (btn?.dataset.fill) {
      input.value = btn.dataset.fill;
      input.focus({ preventScroll: true });
      settle(); // the prompt may be scrolled out of the screen
      return;
    }

    // The photo: phosphor green by default, real colours on demand.
    const fig = target.closest<HTMLElement>("[data-pic]");
    if (fig && target.closest("[data-pic-toggle], .frame")) {
      const on = fig.classList.toggle("color");
      fig.querySelector("[data-pic-toggle]")?.setAttribute("aria-pressed", String(on));
      return;
    }

    // Anywhere else on the glass focuses the prompt, unless the visitor is selecting text.
    if (target.closest("a, button, input") || !target.closest("[data-tty]")) return;
    if (getSelection()?.toString()) return;
    input.focus({ preventScroll: true });
  });

  $("[data-idle]").hidden = true;
  form.hidden = false;
  $("[data-keys]").hidden = false;
  $("[data-pic-toggle]").hidden = false;
}

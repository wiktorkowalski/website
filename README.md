# wiktorkowalski.pl

Personal website as a 42U server rack. Astro 7, fully static, hosted on Cloudflare Workers (static assets).

## Develop

```sh
npm install
npm run dev      # http://localhost:4321, hot reload
npm run check    # astro check (also runs in CI)
npm run build
```

## Content

| What         | Where                                                                                               | Rack device         |
| ------------ | --------------------------------------------------------------------------------------------------- | ------------------- |
| Projects     | `src/content/projects/<slug>.md` (one file = one 2U server, `order` sorts, `hidden: true` unmounts) | SRV-xx              |
| CV           | `src/data/cv.yaml` (`kind: job / school / cert`)                                                    | LOG-01              |
| Stack        | `src/data/stack.yaml` (one key = one switch, ports in order)                                        | SW-01               |
| About        | `src/pages/index.astro`, role line in `src/components/rack/Kvm.astro`                               | KVM-01              |
| Photo        | `src/assets/profile.jpg` (4:5, resized and converted at build time)                                 | KVM-01              |
| Socials, nav | `src/consts.ts`                                                                                     | PDU-01, patch panel |

Latest posts (NAS-01) come from `https://blog.wiktorkowalski.pl/posts.json` at build time. Set `BLOG_URL` to read
another blog (e.g. a local `npm run dev` of the blog). If the fetch fails the build still passes, the NAS just
shows the link to the blog.

## What the devices do

Everything is in the HTML, so the page reads fine without JavaScript. With it, the rack can be operated:

- **KVM-01** is a console (`src/lib/terminal.ts`). `help` lists the commands, the keys beside the screen type
  them. It prints the same content as the rest of the rack (`whoami`, `projects`, `cv`, `stack`, `blog`,
  `contact`, `ls`, `cat <file>`, `grep <word>`) and drives the other devices: `open <name>` slides a server
  out, `seek <year>` winds the tape. Tab completes, ↑ ↓ recall. A new project or CV entry shows up in the
  console on its own.
- **SRV-xx** slide out (button, click on the front panel, or `/#srv-<slug>`). The tray holds the body of the
  project's Markdown file and a status panel. For GitHub repositories the panel asks the public GitHub API
  from the visitor's browser for the last push, languages and three latest commits (`src/lib/github.ts`). No
  token, nothing at build time; if GitHub does not answer, the static rows stay.
- **LOG-01** draws `cv.yaml` on a tape: drag the read head, use the transport keys or the arrow keys. A date
  that is only a year (`from: "2017"`) is drawn from the middle of that year, so write `2017-10` where the
  month matters. No `to` means until now.
- **SW-01**: a port lights up the servers whose `stack` lists that technology and the jobs in `cv.yaml` that
  mention it. A port nothing uses is just a label.
- **UPS-01** has a key that copies the address.

The devices talk through two DOM events, `rack:server` and `rack:seek` (`src/lib/rack-bus.ts`).

`/cv`, `/projects` and `/skills` from the old site redirect to the device that holds that content now
(`worker.js`).

The picture for link previews is `public/og.png`. Its source is `scripts/og.html`: open it in a browser at
1200×630 and save a screenshot after changing the photo or the text.

## Deploy

Cloudflare Workers Builds: `npm run build`, assets from `dist/` (see `wrangler.jsonc`). Every PR gets a preview URL.
A blog deploy triggers a rebuild of this site through a Cloudflare deploy hook so the NAS stays fresh.

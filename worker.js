// Serves the static site. Two redirects come first: www to the apex, and the pages of the
// old site (/cv, /projects, /skills) to the rack device that holds that content now.
const MOVED = {
  "/cv": "/#log",
  "/projects": "/#projects",
  "/skills": "/#stack",
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname.startsWith("www.")) {
      url.hostname = url.hostname.slice(4);
      return Response.redirect(url.toString(), 301);
    }
    const moved = MOVED[url.pathname.replace(/\/$/, "")];
    if (moved) return Response.redirect(new URL(moved, url).toString(), 301);
    return env.ASSETS.fetch(request);
  },
};

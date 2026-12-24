import api from "./index.js";

const pagesUrl = new URL("https://jerricaqian.github.io/experiment-v3.0/");
const localHosts = ["localhost", "127.0.0.1", "[::1]"];

export default {
  fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (localHosts.includes(url.hostname)) {
      const headers = new Headers(request.headers);
      if (!headers.has("Origin")) headers.set("Origin", url.origin);
      return api.fetch(new Request(request, { headers }), { ...env, ALLOWED_ORIGIN: url.origin }, ctx);
    }
    if (["/", "/index.html"].includes(url.pathname) && ["GET", "HEAD"].includes(request.method)) {
      return Response.redirect(pagesUrl.href, 302);
    }
    return api.fetch(request, { ...env, ALLOWED_ORIGIN: pagesUrl.origin }, ctx);
  }
};

import api from "./index.js";

const pagesOrigin = "https://jerricaqian.github.io";

export default {
  fetch(request, env) {
    const origin = new URL(request.url).origin;
    const headers = new Headers(request.headers);

    // Keep the old preview working while the GitHub Pages frontend is published.
    if (!headers.has("Origin")) headers.set("Origin", origin);
    const allowedOrigin = headers.get("Origin") === pagesOrigin ? pagesOrigin : origin;

    return api.fetch(new Request(request, { headers }), { ...env, ALLOWED_ORIGIN: allowedOrigin });
  }
};

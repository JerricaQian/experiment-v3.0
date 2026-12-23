import api from "./index.js";

export default {
  fetch(request, env) {
    const origin = new URL(request.url).origin;
    const headers = new Headers(request.headers);

    // Browsers omit Origin on same-origin GET requests.
    if (!headers.has("Origin")) headers.set("Origin", origin);

    return api.fetch(new Request(request, { headers }), { ...env, ALLOWED_ORIGIN: origin });
  }
};

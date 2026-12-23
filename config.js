const isLocalPreview = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);

window.FIELDWORK_CONFIG = {
  aiApiUrl: isLocalPreview
    ? new URL("/api/ai", window.location.href).href
    : "https://design-cognition-experiment-v3.2096123522.workers.dev/api/ai"
};

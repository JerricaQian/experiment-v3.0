window.FIELDWORK_CONFIG = {
  // The test site serves its own API on the same origin.
  aiApiUrl: new URL("/api/ai", window.location.href).href
};

import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import worker from "../src/index.js";

function testDatabase() {
  const db = new DatabaseSync(":memory:");
  return {
    prepare(sql) {
      const query = args => ({
        bind: (...values) => query(values),
        first: async () => db.prepare(sql).get(...args) ?? null,
        run: () => db.prepare(sql).run(...args)
      });
      return query([]);
    },
    async batch(queries) {
      db.exec("BEGIN");
      try {
        for (const query of queries) query.run();
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    }
  };
}

test("the site password protects experiments and prompt settings while releases remain immutable", async (t) => {
  const origin = "https://fieldwork.test";
  const password = "local-site-password";
  const env = { ALLOWED_ORIGIN: origin, SITE_PASSWORD: password, PROMPTS_DB: testDatabase(), OPENAI_API_KEY: "test-model-key" };
  const requests = [];
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    requests.push(JSON.parse(options.body));
    return Response.json({ choices: [{ message: { content: "测试回复" } }] });
  });
  const settings = "/api/prompt-settings";
  const task = { condition: "AC", stage: "问题定义", taskPrompt: "设计一道题", participantInput: "被试想法" };
  const call = (path, method, body, token, source = origin, client = "192.0.2.1") => worker.fetch(new Request(`https://worker.test${path}`, {
    method,
    headers: { Origin: source, "CF-Connecting-IP": client, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  }), env);

  assert.equal((await call(settings, "GET")).status, 401);
  assert.equal((await call("/api/prompt-session", "POST")).status, 401);
  assert.equal((await call("/api/ai", "POST", task)).status, 401);
  assert.equal((await call("/api/site-access", "POST", { password: "wrong" })).status, 401);
  assert.equal((await call("/api/site-access", "POST", { password }, undefined, "https://elsewhere.test")).status, 403);
  const { token } = await (await call("/api/site-access", "POST", { password })).json();
  assert.match(token, /^[a-f\d]{64}$/);
  assert.equal((await call("/api/site-access", "GET", undefined, token)).status, 200);
  const initial = await (await call(settings, "GET", undefined, token)).json();
  assert.equal(initial.version, 1);
  assert.ok(initial.prompts.AC.format.includes("AI的创造性贡献"));
  const firstSession = await (await call("/api/prompt-session", "POST", undefined, token)).json();
  assert.equal(firstSession.version, 1);

  const draft = { role: "新版独立指令", format: "新版回复格式" };
  assert.equal((await call(`${settings}/test`, "POST", { ...task, draft })).status, 401);
  assert.equal((await call(`${settings}/test`, "POST", { ...task, draft }, token)).status, 200);
  assert.match(requests.at(-1).messages[0].content, /新版回复格式/);
  assert.deepEqual(requests.at(-1).messages[1], { role: "user", content: task.participantInput });
  assert.equal((await (await call(settings, "GET", undefined, token)).json()).version, 1);

  const publish = { baseVersion: 1, prompts: { ...initial.prompts, AC: draft } };
  assert.equal((await call(`${settings}/publish`, "POST", publish)).status, 401);
  const newRelease = await (await call(`${settings}/publish`, "POST", publish, token)).json();
  assert.equal(newRelease.version, 2);
  assert.equal((await call(`${settings}/publish`, "POST", publish, token)).status, 409);
  const secondSession = await (await call("/api/prompt-session", "POST", undefined, token)).json();
  assert.equal(secondSession.version, 2);
  assert.equal((await call("/api/ai", "POST", { ...task, sessionId: crypto.randomUUID() }, token)).status, 404);

  const oldReply = await (await call("/api/ai", "POST", { ...task, sessionId: firstSession.sessionId }, token)).json();
  assert.equal(oldReply.version, 1);
  assert.match(requests.at(-1).messages[0].content, /AI的创造性贡献/);
  const newReply = await (await call("/api/ai", "POST", { ...task, sessionId: secondSession.sessionId }, token)).json();
  assert.equal(newReply.version, 2);
  assert.match(requests.at(-1).messages[0].content, /新版独立指令/);
  assert.match(requests.at(-1).messages[0].content, /当前题目：设计一道题/);
  assert.equal((await call("/api/ai", "POST", task, token)).status, 400);

  t.mock.method(globalThis, "fetch", async () => Response.json({
    error: { code: "invalid_api_key", message: "sensitive upstream detail" }
  }, { status: 401 }));
  const failedPreview = await call(`${settings}/test`, "POST", { ...task, draft }, token);
  assert.equal(failedPreview.status, 502);
  const previewError = await failedPreview.json();
  assert.match(previewError.error, /OpenAI HTTP 401 \/ invalid_api_key/);
  assert.doesNotMatch(previewError.error, /sensitive upstream detail/);
  const failedExperiment = await call("/api/ai", "POST", { ...task, sessionId: secondSession.sessionId }, token);
  assert.doesNotMatch((await failedExperiment.json()).error, /invalid_api_key/);

  for (let attempt = 0; attempt < 8; attempt++) {
    assert.equal((await call("/api/site-access", "POST", { password: "wrong" }, undefined, origin, "192.0.2.2")).status, 401);
  }
  assert.equal((await call("/api/site-access", "POST", { password }, undefined, origin, "192.0.2.2")).status, 429);
  const now = Date.now();
  t.mock.method(Date, "now", () => now + 25 * 60 * 60 * 1000);
  assert.equal((await call(settings, "GET", undefined, token)).status, 401);
  assert.equal((await call("/api/site-access", "POST", { password }, undefined, origin, "192.0.2.2")).status, 201);
});

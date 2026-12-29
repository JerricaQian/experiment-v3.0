import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import worker from "../src/index.js";
import defaultTaskContent from "../../task-content.json" with { type: "json" };

function testDatabase(legacy, taskRelease) {
  const db = new DatabaseSync(":memory:");
  if (legacy) {
    db.exec(`CREATE TABLE prompt_versions (version INTEGER PRIMARY KEY AUTOINCREMENT, prompts TEXT NOT NULL, published_at TEXT NOT NULL);
      CREATE TABLE prompt_sessions (id TEXT PRIMARY KEY, version INTEGER NOT NULL REFERENCES prompt_versions(version));`);
    db.prepare("INSERT INTO prompt_versions (prompts, published_at) VALUES (?, ?)").run(JSON.stringify(legacy.prompts), "2026-11-16");
    db.prepare("INSERT INTO prompt_sessions (id, version) VALUES (?, 1)").run(legacy.sessionId);
  }
  if (taskRelease) {
    db.exec("CREATE TABLE task_content_versions (version INTEGER PRIMARY KEY AUTOINCREMENT, content TEXT NOT NULL, published_at TEXT NOT NULL)");
    db.prepare("INSERT INTO task_content_versions (version, content, published_at) VALUES (?, ?, ?)")
      .run(taskRelease.version, JSON.stringify(taskRelease.content), "2026-12-23");
  }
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

test("C/P/G get independent versioned prompts while existing releases and sessions remain usable", async t => {
  const origin = "https://fieldwork.test";
  const password = "local-site-password";
  const oldSessionId = crypto.randomUUID();
  const legacy = { AC: { role: "旧版本独立指令", format: "" } };
  const env = { ALLOWED_ORIGIN: origin, SITE_PASSWORD: password,
    OPENAI_API_KEY: "test-key", PROMPTS_DB: testDatabase({ sessionId: oldSessionId, prompts: legacy }) };
  const requests = [];
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    requests.push(JSON.parse(options.body));
    return Response.json({ choices: [{ message: { content: "第一句。\n第二句。\n第三句。" } }] });
  });
  const call = (path, method, body, token) => worker.fetch(new Request(`https://worker.test/api/${path}`, {
    method,
    headers: { Origin: origin, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  }), env);

  const { token } = await (await call("site-access", "POST", { password })).json();
  const query = "?protocol=cpg";
  const release = await (await call("prompt-settings" + query, "GET", undefined, token)).json();
  assert.equal(release.version, 2);
  assert.deepEqual(Object.keys(release.prompts), ["C", "P", "G"]);
  const session = await (await call("prompt-session" + query, "POST", undefined, token)).json();
  assert.equal(session.protocol, "cpg");
  assert.equal(session.version, 2);

  const task = { stage: "类比推理", taskPrompt: "请参照 Keep 案例", participantInput: "暂无" };
  const cpgInstructions = { C: /连续进行三步推断/, P: /三个具有实质差异的独立判断/, G: /不限定不同信息之间的关系/ };
  for (const [condition, instruction] of Object.entries(cpgInstructions)) {
    const response = await call("ai", "POST", { ...task, condition, sessionId: session.sessionId }, token);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).text.split("\n").length, 3);
    const prompt = requests.at(-1).messages[0].content;
    assert.match(prompt, instruction);
    assert.match(prompt, /本轮设计任务：请参照 Keep 案例/);
    assert.doesNotMatch(prompt, /不得直接生成完整最终方案/);
  }

  const old = await call("ai", "POST", { ...task, condition: "AC", sessionId: oldSessionId }, token);
  assert.equal((await old.json()).version, 1);
  assert.match(requests.at(-1).messages[0].content, /旧版本独立指令/);
  assert.equal((await call("ai", "POST", { ...task, condition: "C", sessionId: oldSessionId }, token)).status, 409);

  const draft = { role: "调整后的 C 指令", format: "" };
  const published = await call("prompt-settings/publish" + query, "POST", {
    baseVersion: release.version, prompts: { ...release.prompts, C: draft }
  }, token);
  assert.equal((await published.json()).version, 3);
  const newSession = await (await call("prompt-session" + query, "POST", undefined, token)).json();
  for (const [active, expected] of [[session, cpgInstructions.C], [newSession, /调整后的 C 指令/]]) {
    const response = await call("ai", "POST", { ...task, condition: "C", sessionId: active.sessionId }, token);
    assert.equal((await response.json()).version, active.version);
    assert.match(requests.at(-1).messages[0].content, expected);
  }
  const currentLegacy = await (await call("prompt-settings", "GET", undefined, token)).json();
  assert.deepEqual(currentLegacy.prompts, legacy);
});

test("editing task copy creates a new version while existing experiment snapshots stay fixed", async () => {
  const origin = "https://fieldwork.test";
  const password = "local-site-password";
  const env = { ALLOWED_ORIGIN: origin, SITE_PASSWORD: password, PROMPTS_DB: testDatabase() };
  const call = (path, method, body, token) => worker.fetch(new Request(`https://worker.test/api/${path}`, {
    method, headers: { Origin: origin, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  }), env);

  assert.equal((await call("task-content", "GET")).status, 401);
  assert.equal((await call("task-content/publish", "POST", {})).status, 401);
  const { token } = await (await call("site-access", "POST", { password })).json();
  const first = await (await call("task-content", "GET", undefined, token)).json();
  assert.equal(first.version, 1);
  const path = "prompt-session?protocol=cpg&content=1";
  const originalSession = await (await call(path, "POST", undefined, token)).json();
  assert.deepEqual(originalSession.taskContent, first);

  const edited = structuredClone(first.content);
  edited.stages[0] = "更新的阶段名";
  edited.instructions.aiInstruction = "使用本题提示继续思考";
  edited.questions.T01.prompts[0] = "更新的题干";
  edited.questions.T09.caseText = "第一段\n第二段";
  const invalid = structuredClone(edited);
  invalid.questions.T01.prompts[0] = "";
  assert.equal((await call("task-content/publish", "POST", { baseVersion: 1, content: invalid }, token)).status, 400);
  assert.equal((await call("task-content", "GET", undefined, token)).status, 200);

  const response = await call("task-content/publish", "POST", { baseVersion: 1, content: edited }, token);
  assert.equal(response.status, 201);
  const published = await response.json();
  assert.equal(published.version, 2);
  assert.deepEqual(published.content, edited);
  assert.equal((await call("task-content/publish", "POST", { baseVersion: 1, content: first.content }, token)).status, 409);

  const newSession = await (await call(path, "POST", undefined, token)).json();
  assert.deepEqual(newSession.taskContent, published);
  assert.deepEqual(originalSession.taskContent, first);
  assert.equal(newSession.version, originalSession.version);
  const legacy = await (await call("prompt-session?protocol=cpg", "POST", undefined, token)).json();
  assert.equal(legacy.taskContent, undefined);
});

test("new guidance appears for a published older release without replacing its edits or version number", async () => {
  const content = structuredClone(defaultTaskContent);
  const newKeys = ["humanInputTitle", "questionBellHint", "recallBellHint", "noAiIntro", "cpgIntro", "modeC", "modeP", "modeG"];
  for (const key of newKeys) delete content.instructions[key];
  content.instructions.preInstruction = "形成的想法";
  content.stages[1] = "已有阶段标题";
  content.questions.T03.prompts[0] = "已发布的题干";
  content.instructions.recallTitle = "已发布的口述指引";

  const origin = "https://fieldwork.test";
  const password = "local-site-password";
  const env = { ALLOWED_ORIGIN: origin, SITE_PASSWORD: password,
    PROMPTS_DB: testDatabase(undefined, { version: 5, content }) };
  const call = (path, method, body, token) => worker.fetch(new Request(`https://worker.test/api/${path}`, {
    method, headers: { Origin: origin, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  }), env);

  const { token } = await (await call("site-access", "POST", { password })).json();
  const sessionReply = await (await call("prompt-session?protocol=cpg&content=1", "POST", undefined, token)).json();
  assert.equal(sessionReply.taskContent.version, 5);
  assert.deepEqual(sessionReply.taskContent.content, {
    ...content, instructions: { ...defaultTaskContent.instructions, ...content.instructions, preInstruction: "提出想进一步探讨的问题/想法" }
  });
  const draft = structuredClone(sessionReply.taskContent.content);
  draft.instructions.questionBellHint = "调整后的敲铃提示";
  const latest = await (await call("task-content/publish", "POST", { baseVersion: 5, content: draft }, token)).json();
  assert.equal(latest.version, 6);

  const oldClient = structuredClone(content);
  oldClient.questions.T03.prompts[0] = "旧版编辑器保存的题干";
  const next = await (await call("task-content/publish", "POST", { baseVersion: 6, content: oldClient }, token)).json();
  assert.equal(next.version, 7);
  assert.equal(next.content.instructions.questionBellHint, draft.instructions.questionBellHint);
  assert.equal(next.content.questions.T03.prompts[0], oldClient.questions.T03.prompts[0]);
});

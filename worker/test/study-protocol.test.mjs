import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import worker from "../src/index.js";
import schedule from "../../study-schedule.json" with { type: "json" };
import defaultTaskContent from "../../task-content.json" with { type: "json" };
import { allowedSteps, auditTaskReferences, makeUserText, scheduleFor, steps } from "../src/study-protocol.js";

const origin = "https://example.test";
const password = "local-test-password";
const source = readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
const originalPrompts = Object.fromEntries([...source.matchAll(/^  ([CPG]): \{ role: `([\s\S]*?)`, format: "" \}/gm)]
  .map(([, mode, prompt]) => [mode, prompt]));

function fixture(modelResponse) {
  const storage = new DatabaseSync(":memory:");
  let failArchive = false;
  const db = {
    prepare(sql) {
      const query = values => ({
        sql,
        bind: (...args) => query(args),
        first: async () => storage.prepare(sql).get(...values) ?? null,
        all: async () => ({ results: storage.prepare(sql).all(...values) }),
        run: () => storage.prepare(sql).run(...values)
      });
      return query([]);
    },
    async batch(queries) {
      storage.exec("BEGIN");
      try {
        const responses = [];
        for (const query of queries) {
          if (failArchive && query.sql.includes("UPDATE study_trials SET final_idea")) {
            failArchive = false;
            throw new Error("simulated write failure");
          }
          responses.push(await query.all());
        }
        storage.exec("COMMIT");
        return responses;
      } catch (error) {
        storage.exec("ROLLBACK");
        throw error;
      }
    }
  };
  const env = { ALLOWED_ORIGIN: origin, SITE_PASSWORD: password, OPENAI_API_KEY: "local-model-stub", PROMPTS_DB: db };
  const jobs = [];
  const requests = [];
  const mock = async (_url, options) => {
    requests.push(JSON.parse(options.body));
    await new Promise(resolve => setImmediate(resolve));
    return modelResponse(requests.length);
  };
  let token;
  async function call(path, body) {
    const request = new Request(`https://worker.test/api/${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { Origin: origin, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const result = await worker.fetch(request, env, { waitUntil: job => jobs.push(job) });
    return { status: result.status, data: await result.json() };
  }
  return { storage, requests, jobs, mock, call, failNextArchive() { failArchive = true; },
    async authenticate() { token = (await call("site-access", { password })).data.token; } };
}

function identity(row) {
  return { position: row.position, trialId: row.id, roundId: row.roundId, step: row.step, submissionId: row.submissionId };
}

test("the 36 source schedules have six different materials, two rounds per mode and complementary sources", () => {
  assert.equal(Object.keys(schedule).length, 36);
  for (let number = 1; number <= 36; number++) {
    const plan = scheduleFor(number, "session");
    assert.equal(plan.cycle, 1);
    assert.equal(plan.rounds[0].mode, "no-ai");
    assert.ok(plan.rounds[0].sources.every(source => source === "independent"));
    const formal = plan.rounds.slice(1);
    assert.deepEqual(plan.rounds.map(round => round.questionSet).sort(),
      ["T01", "T02", "T03", "T04", "T05", "T06", "T07"]);
    assert.deepEqual(formal.map(round => [round.mode, round.material, round.sources.join("")].join(" ")),
      schedule[plan.scheduleId]);
    for (const round of formal) assert.equal(Number(round.questionSet.slice(1)), Number(round.material.slice(1)) + 1);
    for (const mode of ["C", "P", "G"]) {
      const [first, second, ...extra] = formal.filter(round => round.mode === mode);
      assert.ok(first && second && extra.length === 0);
      assert.equal(first.sources.length, 7);
      assert.ok(first.sources.every((source, index) => source !== second.sources[index]));
    }
  }
  assert.equal(scheduleFor(37, "session").cycle, 2);
  assert.equal(scheduleFor(37, "session").scheduleId, "S01");
  assert.deepEqual(scheduleFor(1, "id").rounds, scheduleFor(37, "id").rounds);
});

test("the bank audit reports explicit out-of-scope references before allocating a new session", async () => {
  assert.deepEqual(auditTaskReferences(defaultTaskContent), []);
  const published = structuredClone(defaultTaskContent);
  published.questions.T02.prompts[3] = "请参照以上案例，并根据第1步的内容创造一个新的想法。";
  published.questions.T07.prompts[4] = "请使用第六步的成果，分析第二步的可行性。";
  assert.deepEqual(auditTaskReferences(published), [
    "T02 第 4 步（类比推理）要求引用第 1 步",
    "T07 第 5 步（反思）要求引用第 6 步"
  ]);
  const simulation = fixture(() => assert.fail("No request should reach the model"));
  await simulation.authenticate();
  assert.equal((await simulation.call("task-content/publish", { baseVersion: 1, content: published })).status, 201);
  const blocked = await simulation.call("study", { participantId: "MOCK-REFERENCE", enrollment: 1 });
  assert.equal(blocked.status, 409);
  assert.deepEqual(blocked.data.conflicts, auditTaskReferences(published));
  assert.equal(simulation.storage.prepare("SELECT COUNT(*) AS total FROM study_sessions").get().total, 0);
});

test("S01 completes No AI and 42 formal trials with one isolated call per A question", async t => {
  const simulation = fixture(() => Response.json({ choices: [{ message: { content: "模拟模型回复\n此文本不能自动进入后续模型请求。" } }] }));
  t.mock.method(globalThis, "fetch", simulation.mock);
  assert.equal((await simulation.call("study", { participantId: "MOCK-S01", enrollment: 1 })).status, 401);
  await simulation.authenticate();
  const reviewedCopy = structuredClone(defaultTaskContent);
  reviewedCopy.stages = ["请根据题目构想场景", "定义设计问题", "构想一个设计方案", "基于案例，补充新的想法",
    "反思想法可行性", "重构你的想法", "将其他内容合成进想法中"];
  for (const questions of Object.values(reviewedCopy.questions)) {
    questions.prompts[3] = "请参照案例，基于你刚刚的想法，创造一个新的想法。";
    questions.prompts[4] = "请思考你刚刚构思的想法的可行性";
  }
  assert.equal((await simulation.call("task-content/publish", { baseVersion: 1, content: reviewedCopy })).status, 201);
  const { data: session } = await simulation.call("study", { participantId: "MOCK-S01", enrollment: 1 });
  const root = `study/${session.id}`;
  assert.equal(session.taskContent.version, 2);
  assert.deepEqual(session.rounds.slice(1).map(round => [round.mode, round.material, round.sources.join("")]), [
    ["G", "T5", "AAAHHHA"], ["C", "T3", "HHAHAAA"], ["P", "T2", "HHHAAAA"],
    ["G", "T6", "HHHAAAH"], ["C", "T1", "AAHAHHH"], ["P", "T4", "AAAHHHH"]
  ]);
  assert.equal((await simulation.call("study", { participantId: "OTHER", enrollment: 1 })).status, 409);
  assert.equal((await simulation.call(`${root}/open`, { position: 1 })).status, 409);
  let duplicateTested = false;
  const callsByMode = { C: 0, P: 0, G: 0 };
  for (let position = 0; position < 49; position++) {
    const round = session.rounds[Math.floor(position / 7)];
    const step = position % 7 + 1;
    const formal = round.number > 0;
    const open = await simulation.call(`${root}/open`, { position });
    assert.equal(open.status, 200, JSON.stringify(open.data));
    let trial = open.data;
    assert.equal((await simulation.call(`${root}/open`, { position })).data.id, trial.id);
    const publishedIndex = step - 1;
    const publishedSet = reviewedCopy.questions[round.questionSet];
    assert.equal(trial.task.stageTitle, reviewedCopy.stages[publishedIndex]);
    assert.equal(trial.task.prompt, publishedSet.prompts[publishedIndex]);
    assert.equal(trial.task.caseText, step === 4 ? publishedSet.caseText : "");
    assert.equal(trial.step, step);
    assert.equal(trial.originalStep, undefined);
    if (formal && step === 5) assert.deepEqual(trial.materials.map(m => m.step), [2, 3, 4]);
    if (formal && step === 6) assert.deepEqual(trial.materials.map(m => m.step), [2, 3, 5]);
    if (formal && step === 7) assert.deepEqual(trial.materials.slice(-2).map(m => m.activity), ["反思", "重构"]);
    const materialSteps = formal ? allowedSteps[step - 1] : [];
    assert.deepEqual(trial.materials.map(material => material.step), materialSteps);
    for (const material of trial.materials) {
      assert.deepEqual(material, { step: material.step, activity: steps[material.step - 1],
        fieldName: "最终想法", text: `正式成果 R${round.number}-${material.step}\n原文保留 ` });
    }
    const question = `  本轮问题 R${round.number}-${step}\n原文结尾 `;
    if (formal) {
      assert.equal(trial.task.name, steps[step - 1]);
      const preData = { preRecall: "初步构思口述", pre: 5 };
      assert.equal((await simulation.call(`${root}/question`, { ...identity(trial), question })).status, 400);
      const locked = await simulation.call(`${root}/question`, { ...identity(trial), question, ...preData });
      assert.equal(locked.status, 200);
      trial = locked.data;
      assert.equal(trial.question, question);
      assert.equal(trial.preRecall, preData.preRecall);
      assert.deepEqual(trial.effort, { pre: 5 });
      assert.equal((await simulation.call(`${root}/question`, { ...identity(trial), question, ...preData, pre: 2 })).status, 409);
      assert.equal((await simulation.call(`${root}/question`, { ...identity(trial), question, ...preData })).data.submissionId, trial.submissionId);
      assert.equal((await simulation.call(`${root}/question`, { ...identity(trial), ...preData, question: "改写故障测试" })).status, 409);
    }
    const isHuman = trial.source === "H";
    const human = { ...identity(trial), humanAnswer: `  H ${position} 本人回答\n第二行保留空格  ` };
    if (isHuman) {
      assert.equal((await simulation.call(`${root}/human`, { ...human, humanAnswer: "   " })).status, 400);
      assert.equal((await simulation.call(`${root}/human`, { ...human, submissionId: "wrong" })).status, 409);
      const incomplete = { ...identity(trial), effort: { post: 5 }, finalIdea: "最终想法", recall: "", events: [] };
      assert.equal((await simulation.call(`${root}/save`, incomplete)).status, 409);
      const submitted = await simulation.call(`${root}/human`, human);
      assert.equal(submitted.status, 200);
      assert.equal(submitted.data.humanAnswer, human.humanAnswer);
      assert.ok(submitted.data.humanAt);
      assert.equal((await simulation.call(`${root}/human`, human)).data.humanAt, submitted.data.humanAt);
      assert.equal((await simulation.call(`${root}/human`, { ...human, humanAnswer: "改写" })).status, 409);
      const resumed = await simulation.call(root);
      assert.equal(resumed.data.trials.find(row => row.id === trial.id).humanAnswer, human.humanAnswer);
    } else {
      assert.equal((await simulation.call(`${root}/human`, human)).status, 409);
    }
    if (trial.source === "A") {
      const before = simulation.requests.length;
      assert.equal((await simulation.call(`${root}/ai`, { ...identity(trial), roundId: "another-round" })).status, 409);
      if (!duplicateTested) {
        await Promise.all([simulation.call(`${root}/ai`, identity(trial)), simulation.call(`${root}/ai`, identity(trial))]);
        duplicateTested = true;
      } else {
        await simulation.call(`${root}/ai`, identity(trial));
      }
      await Promise.all(simulation.jobs);
      const recovered = await simulation.call(`${root}/ai`, identity(trial));
      assert.equal(recovered.data.aiStatus, "answered");
      assert.match(recovered.data.aiReply, /^模拟模型回复/);
      assert.equal(simulation.requests.length, before + 1);
      callsByMode[round.mode]++;
      const actual = simulation.requests.at(-1);
      assert.deepEqual(actual.messages, [
        { role: "system", content: originalPrompts[round.mode] },
        { role: "user", content: makeUserText(trial.task, trial.materials, question) }
      ]);
      assert.equal(actual.store, false);
      assert.doesNotMatch(actual.messages[1].content, /初步构思口述/);
      assert.doesNotMatch(actual.messages[1].content, /MOCK-S01|模拟模型回复|秘密回顾|未提交草稿/);
      assert.equal(actual.messages[1].content.includes("<已有设计内容>"), step !== 1);
      assert.doesNotMatch(actual.messages[1].content.split("<本轮原话>")[0], /本轮问题/);
      trial = recovered.data;
      const afterReload = await simulation.call(root);
      assert.equal(afterReload.data.trials.find(item => item.id === trial.id).aiReply, trial.aiReply);
    } else {
      assert.equal((await simulation.call(`${root}/ai`, identity(trial))).status, 409);
    }
    const mark = { id: crypto.randomUUID(), type: "bell_pressed", phase: "recall", timestamp: "2026-12-24T11:50:00.000+08:00" };
    if (formal) {
      const phase = trial.source === "A" ? "ai-response" : "human-reflection";
      const types = ["answer_source_revealed"];
      if (trial.source === "A") types.push("ai_reply_displayed");
      const first = types.map(type => ({ ...mark, id: crypto.randomUUID(), type, phase }));
      const replay = first.map(event => ({ ...event, id: crypto.randomUUID(), timestamp: "2026-12-24T12:30:00.000+08:00" }));
      assert.equal((await simulation.call(`${root}/log`, { ...identity(trial), events: first })).status, 200);
      assert.equal((await simulation.call(`${root}/log`, { ...identity(trial), events: replay })).status, 200);
      const resumed = (await simulation.call(root)).data;
      assert.deepEqual(resumed.events.filter(event => event.trialId === trial.id),
        first.map(event => ({ ...event, trialId: trial.id })));
    }
    const ratePartner = formal && step === 5 && trial.source === "A";
    assert.equal(trial.requiresSatisfaction, ratePartner);
    const effort = formal ? { post: 9 } : { noAi: 5 };
    if (ratePartner) {
      effort.satisfaction = 7;
      const checkpoint = { phase: "final-idea", initial: question, finalIdea: "", recall: "", seconds: 40,
        effort: { pre: 5, post: 9, satisfaction: 4 } };
      const draft = { ...identity(trial), events: [], checkpoint };
      assert.equal((await simulation.call(`${root}/log`, draft)).status, 200);
      assert.deepEqual((await simulation.call(root)).data.checkpoint.effort, checkpoint.effort);
    }
    const save = { ...identity(trial), effort, finalIdea: `正式成果 R${round.number}-${step}\n原文保留 `, recall: "秘密回顾",
      events: [mark, mark] };
    if (ratePartner) {
      for (const satisfaction of [undefined, 0, 8, 2.5, "5"]) {
        assert.equal((await simulation.call(`${root}/save`, { ...save, effort: { post: 9, satisfaction } })).status, 400);
      }
    } else {
      assert.equal((await simulation.call(`${root}/save`, { ...save, effort: { ...effort, satisfaction: 4 } })).status, 400);
    }
    if (position === 0 || position === 7) {
      for (const invalid of [undefined, {}, { ...effort, noAi: 0 }, { ...effort, noAi: 10 }, { ...effort, noAi: 2.5 },
        formal ? { noAi: 2, pre: 5 } : { noAi: 2, pre: 5, post: 9 }]) {
        assert.equal((await simulation.call(`${root}/save`, { ...save, effort: invalid })).status, 400);
      }
    }
    if (position === 13) {
      simulation.failNextArchive();
      assert.equal((await simulation.call(`${root}/save`, save)).status, 503);
      assert.equal((await simulation.call(`${root}/open`, { position: position + 1 })).status, 409);
    }
    const archived = await simulation.call(`${root}/save`, save);
    assert.equal(archived.status, 200);
    assert.ok(archived.data.completedAt);
    assert.equal(archived.data.humanAnswer, isHuman ? human.humanAnswer : null);
    assert.deepEqual(archived.data.effort, formal ? { pre: 5, ...effort } : effort);
    if (formal) assert.equal(archived.data.preRecall, "初步构思口述");
    assert.equal((await simulation.call(`${root}/save`, save)).data.completedAt, archived.data.completedAt);
    if (formal) {
      assert.equal((await simulation.call(`${root}/save`, { ...save, submissionId: "different" })).status, 409);
    }
  }
  const final = (await simulation.call(root)).data;
  assert.equal(final.completed, 49);
  assert.equal(final.trials.filter(row => row.humanAnswer).length, 21);
  assert.equal(final.trials.flatMap(row => Object.values(row.effort)).length, 94);
  const rated = final.trials.filter(row => row.effort.satisfaction != null);
  assert.deepEqual(rated.map(row => session.rounds[Math.floor(row.position / 7)].mode).sort(), ["C", "G", "P"]);
  assert.equal(final.events.filter(event => event.type === "bell_pressed").length, 49);
  assert.equal(final.events.filter(event => event.type === "answer_source_revealed").length, 42);
  assert.equal(final.events.filter(event => event.type === "ai_reply_displayed").length, 21);
  assert.equal(simulation.requests.length, 21);
  assert.deepEqual(callsByMode, { C: 7, P: 7, G: 7 });
  assert.equal((await simulation.call(`${root}/open`, { position: 49 })).status, 400);
  console.log("S01：49 项归档；No AI 0 次；C/P/G 各 7 次，模型合计 21 次；重复打标只存一笔。");
});

async function openLockedAiTrial(simulation, participantId) {
  await simulation.authenticate();
  const session = (await simulation.call("study", { participantId, enrollment: 1 })).data;
  const root = `study/${session.id}`;
  for (let position = 0; position < 7; position++) {
    const trial = (await simulation.call(`${root}/open`, { position })).data;
    await simulation.call(`${root}/save`, { ...identity(trial), recall: "", effort: { noAi: 5 }, events: [] });
  }
  const current = (await simulation.call(`${root}/open`, { position: 7 })).data;
  const locked = (await simulation.call(`${root}/question`, { ...identity(current), pre: 7, preRecall: "", question: "  保留原始问题  " })).data;
  return { root, locked };
}

test("legacy trials keep their original answers, source, IDs and satisfaction under the corrected steps", async () => {
  const simulation = fixture(() => assert.fail("No calls during historical read"));
  await simulation.authenticate();
  const { data: session } = await simulation.call("study", { participantId: "MOCK-OLD-STEPS", enrollment: 1 });
  const root = "study/" + session.id;
  const round = session.rounds[2];
  const db = simulation.storage;
  const add = db.prepare(`INSERT INTO study_trials
    (id, session_id, position, round_id, step, source, task, materials, final_idea, completed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const ids = [crypto.randomUUID(), crypto.randomUUID()];
  for (const [index, name] of ["突变", "反思"].entries()) {
    const materials = index ? [{ step: 5, activity: "突变", fieldName: "最终想法", text: "旧重构" }] : [];
    add.run(ids[index], session.id, 18 + index, round.id, 5 + index, round.sources[4 + index],
      JSON.stringify({ name, stageTitle: name, prompt: "旧题" }), JSON.stringify(materials),
      index ? "原反思" : "旧重构", new Date().toISOString());
  }
  db.prepare("INSERT INTO study_effort (trial_id,ratings) VALUES (?, ?)").run(ids[1], '{"post":7,"satisfaction":4}');
  const resumed = (await simulation.call(root)).data;
  const reflection = resumed.trials.find(t => t.step === 5);
  const reframe = resumed.trials.find(t => t.step === 6);
  assert.equal(reframe.originalStep, 5);
  assert.equal(reframe.id, ids[0]);
  assert.equal(reframe.finalIdea, "旧重构");
  assert.equal(reframe.requiresSatisfaction, false);
  assert.equal(reflection.originalStep, 6);
  assert.equal(reflection.id, ids[1]);
  assert.equal(reflection.finalIdea, "原反思");
  assert.equal(reflection.requiresSatisfaction, true);
  assert.equal(reflection.effort.satisfaction, 4);
  assert.equal(reflection.materials[0].step, 6);
  assert.equal(reflection.materials[0].text, reframe.finalIdea);
  assert.equal(resumed.rounds[2].sources[4], reflection.source);
  assert.equal((await simulation.call(root + "/log", { ...identity(reflection), events: [] })).status, 200);
  assert.equal(db.prepare("SELECT step FROM study_trials WHERE id = ?").get(ids[1]).step, 6);
});

test("only an explicit retry can recover a failed A trial with the same locked question", async t => {
  const simulation = fixture(attempt => attempt === 1
    ? Response.json({ error: "simulated" }, { status: 403 })
    : Response.json({ choices: [{ message: { content: "模拟重试回答" } }] }));
  t.mock.method(globalThis, "fetch", simulation.mock);
  const { root, locked } = await openLockedAiTrial(simulation, "MOCK-FAIL");
  await simulation.call(`${root}/ai`, identity(locked));
  await Promise.all(simulation.jobs);
  const recovery = (await simulation.call(`${root}/ai`, identity(locked))).data;
  assert.equal(recovery.aiStatus, "failed");
  assert.equal(recovery.source, "A");
  assert.equal(recovery.question, "  保留原始问题  ");
  assert.equal(simulation.requests.length, 1);
  assert.equal((await simulation.call(`${root}/open`, { position: 8 })).status, 409);

  assert.match(recovery.aiError, /HTTP 403/);
  const retry = { ...identity(locked), retryOf: recovery.aiAt };
  assert.ok(retry.retryOf);
  await Promise.all([simulation.call(`${root}/ai`, retry), simulation.call(`${root}/ai`, retry)]);
  await Promise.all(simulation.jobs);
  const result = (await simulation.call(`${root}/status`, identity(locked))).data;
  assert.equal(result.aiStatus, "answered");
  assert.equal(result.aiReply, "模拟重试回答");
  assert.equal(result.aiError, null);
  assert.equal(result.submissionId, locked.submissionId);
  assert.equal((await simulation.call(`${root}/ai`, retry)).data.aiReply, result.aiReply);
  assert.equal(simulation.requests.length, 2);
  assert.deepEqual(simulation.requests[1], simulation.requests[0]);
});

test("an interrupted request must be retried against the latest failure", async t => {
  const simulation = fixture(() => Response.json({ error: "simulated" }, { status: 502 }));
  t.mock.method(globalThis, "fetch", simulation.mock);
  const { root, locked } = await openLockedAiTrial(simulation, "MOCK-TIMEOUT");
  simulation.storage.prepare("UPDATE study_trials SET ai_status = 'running', ai_started = ? WHERE id = ?")
    .run(Date.now() - 91000, locked.id);
  const timedOut = await simulation.call(`${root}/status`, identity(locked));
  assert.equal(timedOut.data.aiStatus, "failed");
  assert.match(timedOut.data.aiError, /请求中断/);
  assert.equal(simulation.requests.length, 0);
  const retry = { ...identity(locked), retryOf: timedOut.data.aiAt };
  await new Promise(resolve => setTimeout(resolve, 5));
  await simulation.call(`${root}/ai`, retry);
  await Promise.all(simulation.jobs);
  const stale = (await simulation.call(`${root}/ai`, retry)).data;
  assert.equal(stale.aiStatus, "failed");
  assert.match(stale.aiError, /HTTP 502/);
  assert.equal(simulation.requests.length, 1);
});


test("a missing or oversized prior final idea pauses the experiment before the next trial opens", async () => {
  const simulation = fixture(() => assert.fail("No request should reach the model"));
  await simulation.authenticate();
  const session = (await simulation.call("study", { participantId: "MOCK-MATERIAL", enrollment: 2 })).data;
  const root = `study/${session.id}`;
  for (let position = 0; position < 7; position++) {
    const trial = (await simulation.call(`${root}/open`, { position })).data;
    assert.equal((await simulation.call(`${root}/save`, { ...identity(trial), recall: "", effort: { noAi: 5 }, events: [] })).status, 200);
  }
  const trial = (await simulation.call(`${root}/open`, { position: 7 })).data;
  assert.equal(trial.source, "A");
  const update = simulation.storage.prepare("UPDATE study_trials SET final_idea = ?, completed_at = ? WHERE id = ?");
  update.run(null, "test-fixture", trial.id);
  const missing = await simulation.call(`${root}/open`, { position: 8 });
  assert.equal(missing.status, 409);
  assert.match(missing.data.error, /无法读取本轮第 1 步/);
  update.run("原".repeat(12000), "test-fixture", trial.id);
  const oversized = await simulation.call(`${root}/open`, { position: 8 });
  assert.equal(oversized.status, 409);
  assert.match(oversized.data.error, /超过输入上限/);
  const paused = (await simulation.call(root)).data;
  assert.equal(paused.trials.length, 8);
});

test("No AI replacement preserves partial attempts, rejects stale writes and resumes only the active set", async () => {
  const simulation = fixture(() => assert.fail("No AI"));
  await simulation.authenticate();
  const who = { participantId: "MOCK-SWAP", enrollment: 3 };
  const { data: study } = await simulation.call("study", who);
  const root = "study/" + study.id;
  const first = (await simulation.call(root + "/open", { position: 0 })).data;
  const save = { ...identity(first), recall: "已完成", effort: { noAi: 9 }, events: [] };
  assert.equal((await simulation.call(root + "/save", save)).status, 200);
  const second = (await simulation.call(root + "/open", { position: 1 })).data;
  const swap = { ...identity(second), attempt: 0, recall: "  草稿\n下一行  ", effort: { noAi: 6 }, events: [] };
  const reserve = body => simulation.call(root + "/reserve", body);
  assert.equal((await reserve({ ...swap, effort: { noAi: 10 } })).status, 400);
  assert.equal((await reserve({ ...swap, ...identity(first) })).status, 409);
  const changed = await reserve(swap);
  assert.equal(changed.status, 200);
  assert.equal(changed.data.completed, 0);
  assert.equal((await reserve({ ...swap, recall: "旧页面覆盖" })).status, 409);
  assert.equal((await simulation.call(root + "/save", swap)).status, 409);
  const spare = (await simulation.call(root + "/open", { position: 0 })).data;
  assert.equal(spare.recall, null);
  assert.equal(spare.effort, null);
  assert.equal((await reserve({ ...identity(spare), attempt: 1, recall: "只填口述", effort: {}, events: [] })).status, 200);
  const last = (await simulation.call(root + "/open", { position: 0 })).data;
  assert.equal((await reserve({ ...swap, ...identity(last), attempt: 2 })).status, 409);
  assert.equal((await simulation.call(root + "/save", { ...identity(last), recall: "换题后", effort: { noAi: 1 }, events: [] })).status, 200);
  const { data: resumed } = await simulation.call("study", who);
  assert.equal(resumed.completed, 1);
  assert.equal(resumed.noAiAttempt, 2);
  const byId = row => resumed.trials.find(saved => saved.id === row.id);
  assert.equal(byId(first).recall, save.recall);
  assert.equal(byId(second).recall, swap.recall);
  assert.deepEqual(byId(second).effort, swap.effort);
  assert.equal(byId(second).completedAt, null);
  assert.equal(byId(spare).recall, "只填口述");
  assert.equal(byId(spare).effort.noAi, undefined);
  assert.equal(byId(last).recall, "换题后");
  assert.equal(byId(last).effort.noAi, 1);
});

test("an existing session opens its saved formal set even after the new allocation takes effect", async () => {
  const simulation = fixture(() => assert.fail("no model needed"));
  await simulation.authenticate();
  const who = { participantId: "MOCK-LEGACY", enrollment: 1 };
  const { data: session } = await simulation.call("study", who);
  const root = "study/" + session.id;
  const plan = JSON.parse(simulation.storage.prepare("SELECT plan FROM study_sessions WHERE id = ?").get(session.id).plan);
  for (const round of plan.rounds.slice(1)) round.questionSet = "T0" + round.material.slice(1);
  simulation.storage.prepare("UPDATE study_sessions SET plan = ? WHERE id = ?").run(JSON.stringify(plan), session.id);
  const { data: resumed } = await simulation.call("study", who);
  assert.deepEqual(resumed.rounds, plan.rounds);
  for (let position = 0; position < 7; position++) {
    const { data: trial } = await simulation.call(root + "/open", { position });
    assert.equal((await simulation.call(root + "/save", {
      ...identity(trial), recall: "", effort: { noAi: 5 }, events: []
    })).status, 200);
  }
  const { data: opened } = await simulation.call(root + "/open", { position: 7 });
  assert.equal(opened.task.prompt, resumed.taskContent.content.questions.T05.prompts[0]);
  assert.equal(opened.task.theme, "日常通勤");
  const { data: restart } = await simulation.call(root + "/restart", {});
  assert.equal(restart.rounds[1].questionSet, "T06");
  assert.deepEqual(restart.rounds.map(r => r.sources), resumed.rounds.map(r => r.sources));
});

test("re-entering resumes the latest run while restarting preserves the old records and allocation", async () => {
  const simulation = fixture(() => assert.fail("Re-entry does not use the model"));
  await simulation.authenticate();
  const identityFields = { participantId: "MOCK-REENTRY", enrollment: 37 };
  const { data: original } = await simulation.call("study", identityFields);
  const root = `study/${original.id}`;
  const first = (await simulation.call(`${root}/open`, { position: 0 })).data;
  const marker = { id: crypto.randomUUID(), type: "bell_pressed", phase: "recall", timestamp: "2026-12-24T12:15:00.000+08:00" };
  assert.equal((await simulation.call(`${root}/save`, { ...identity(first), recall: "旧场次已归档", effort: { noAi: 3 }, events: [marker] })).status, 200);
  const second = (await simulation.call(`${root}/open`, { position: 1 })).data;
  const checkpoint = { phase: "recall", effort: { noAi: 7 }, recall: "正在填写的口述", finalIdea: "", initial: "", seconds: 43,
    thinkingStarted: true, aiStarted: false };
  assert.equal((await simulation.call(`${root}/log`, { ...identity(second), events: [], checkpoint })).status, 200);
  const { data: resumed } = await simulation.call("study", identityFields);
  assert.equal(resumed.id, original.id);
  assert.equal(resumed.completed, 1);
  assert.deepEqual(resumed.checkpoint, { ...checkpoint, preRecall: "", trialId: second.id, id: original.id });

  const nextCopy = structuredClone(original.taskContent.content);
  nextCopy.stages[2] = "新的阶段名称";
  nextCopy.instructions.humanTitle = "新的本人回答提示";
  const release = await simulation.call("task-content/publish", { baseVersion: original.taskContent.version, content: nextCopy });
  assert.equal(release.status, 201);
  assert.deepEqual((await simulation.call(root)).data.taskContent, original.taskContent);

  const [one, two] = await Promise.all([simulation.call(`${root}/restart`, {}), simulation.call(`${root}/restart`, {})]);
  const restarted = one.data;
  assert.equal(one.status, 200);
  assert.equal(two.data.id, restarted.id);
  assert.notEqual(restarted.id, original.id);
  assert.equal(restarted.runNumber, 2);
  assert.equal(restarted.cycle, 2);
  assert.equal(restarted.scheduleId, "S01");
  assert.equal(restarted.completed, 0);
  assert.deepEqual(restarted.trials, []);
  assert.equal(restarted.checkpoint, null);
  assert.deepEqual(restarted.taskContent, release.data);
  assert.deepEqual(restarted.rounds.map(round => round.sources), original.rounds.map(round => round.sources));
  assert.notEqual(restarted.rounds[1].id, original.rounds[1].id);
  assert.equal((await simulation.call("study", identityFields)).data.id, restarted.id);

  const old = (await simulation.call(root)).data;
  assert.equal(old.archived, true);
  assert.equal(old.trials[0].recall, "旧场次已归档");
  assert.equal(old.events[0].id, marker.id);
  assert.equal((await simulation.call(`${root}/open`, { position: 1 })).status, 409);
  assert.equal((await simulation.call(`study/${restarted.id}/open`, { position: 0 })).status, 200);
});

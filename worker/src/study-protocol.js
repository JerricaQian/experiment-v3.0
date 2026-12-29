import defaultTaskContent from "../../task-content.json" with { type: "json" };
import schedule from "../../study-schedule.json" with { type: "json" };

export function taskInstructions(saved = {}) {
  const copy = { ...defaultTaskContent.instructions, ...saved };
  if (copy.preInstruction === "形成的想法") {
    copy.preInstruction = defaultTaskContent.instructions.preInstruction;
  }
  // The previous default used the reflection instruction as the answer page heading.
  if (saved.humanReflectionTitle == null && saved.humanTitle === copy.humanReflectionTitle) {
    copy.humanTitle = defaultTaskContent.instructions.humanTitle;
  }
  // Older releases used each mode introduction on the question page as well.
  for (const mode of ["C", "P", "G"]) {
    copy[`questionHint${mode}`] = saved[`questionHint${mode}`] ?? copy[`mode${mode}`];
  }
  return copy;
}

export const steps = ["情境构建", "问题定义", "概念生成", "类比推理", "反思", "重构", "合成"];
export const allowedSteps = [[], [1], [1, 2], [2, 3], [2, 3, 4], [2, 3, 5], [1, 2, 3, 4, 5, 6]];
const themes = ["运动健身", "旅行探险", "睡眠与休息", "日常饮食与营养管理", "日常通勤", "语言学习", "闲置物品管理"];
const fieldName = "最终想法";
const maxInputLength = 12000;

// The schedule codes T1–T6 identify slots. Existing sessions read their saved questionSet.
function formalSet(material) {
  return `T0${Number(material.slice(1)) + 1}`;
}

export function scheduleFor(enrollment, sessionId) {
  const scheduleId = `S${String((enrollment - 1) % 36 + 1).padStart(2, "0")}`;
  const rounds = schedule[scheduleId].map((cell, index) => {
    const [mode, material, sources] = cell.split(" ");
    return { id: `${sessionId}:${index + 1}`, number: index + 1, mode, material,
      questionSet: formalSet(material), sources: [...sources] };
  });
  rounds.unshift({ id: `${sessionId}:0`, number: 0, mode: "no-ai", material: "T01",
    questionSet: "T01", sources: Array(7).fill("independent") });
  return { scheduleId, cycle: Math.floor((enrollment - 1) / 36) + 1, rounds };
}

function stepTask(round, step, content) {
  const set = content.questions[round.questionSet];
  const index = step - 1;
  return { name: round.number === 0 ? content.stages[index] : steps[step - 1], stageTitle: content.stages[index], prompt: set.prompts[index],
    caseText: index === 3 ? set.caseText : "", theme: round.number === 0 ? "" : themes[Number(round.questionSet.slice(1)) - 1] };
}

function outsideReferences(prompt, step) {
  const allowed = new Set([step, ...allowedSteps[step - 1]]);
  const ordinal = "一二三四五六七";
  const matches = [...prompt.matchAll(/(?:根据|参照|结合|沿用|使用|参考|回看|引用)[^。？！；\n]{0,16}?第\s*([1-7一二三四五六七])\s*(?:步|项|阶段)/g)];
  return [...new Set(matches.map(([, value]) => Number(value) || ordinal.indexOf(value) + 1).filter(value => !allowed.has(value)))];
}

export function auditTaskReferences(content) {
  const conflicts = [];
  for (let material = 1; material <= 6; material++) {
    const questionSet = formalSet(`T${material}`);
    for (let step = 1; step <= 7; step++) {
      const task = stepTask({ number: 1, material: `T${material}`, questionSet }, step, content);
      const extra = outsideReferences(task.prompt, step);
      if (extra.length) conflicts.push(`${questionSet} 第 ${step} 步（${task.name}）要求引用第 ${extra.join("、")} 步`);
    }
  }
  return conflicts;
}

export function makeUserText(task, materials, question) {
  const originalTask = [task.theme, task.prompt, task.caseText].filter(Boolean).join("\n\n");
  const blocks = [`<设计任务>\n${originalTask}\n</设计任务>`];
  if (materials.length) {
    const prior = materials.map(item => `第 ${item.step} 步 ${item.activity}\n${item.fieldName}：${item.text}`).join("\n\n");
    blocks.push(`<已有设计内容>\n${prior}\n</已有设计内容>`);
  }
  blocks.push(`<本轮原话>\n${question}\n</本轮原话>`);
  return blocks.join("\n");
}

function studyTables(db, suffix = "") {
  const sessions = `study_sessions${suffix}`;
  const trials = `study_trials${suffix}`;
  const events = `study_events${suffix}`;
  return [
    db.prepare(`CREATE TABLE ${sessions} (
      id TEXT PRIMARY KEY, participant TEXT NOT NULL, enrollment INTEGER NOT NULL,
      plan TEXT NOT NULL, copy TEXT NOT NULL, model TEXT NOT NULL, created_at TEXT NOT NULL,
      no_ai_attempt INTEGER NOT NULL DEFAULT 0, run_number INTEGER NOT NULL DEFAULT 1,
      UNIQUE (enrollment, run_number)
    )`),
    db.prepare(`CREATE TABLE ${trials} (
      id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES ${sessions}(id), position INTEGER NOT NULL,
      attempt INTEGER NOT NULL DEFAULT 0, round_id TEXT NOT NULL, step INTEGER NOT NULL, source TEXT NOT NULL,
      task TEXT NOT NULL, materials TEXT NOT NULL, submission_id TEXT, question TEXT,
      ai_status TEXT NOT NULL DEFAULT 'unused', ai_started INTEGER, ai_reply TEXT, ai_error TEXT,
      ai_at TEXT, final_idea TEXT, recall TEXT, completed_at TEXT, UNIQUE (session_id, position, attempt)
    )`),
    db.prepare(`CREATE TABLE ${events} (
      id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES ${sessions}(id),
      trial_id TEXT NOT NULL REFERENCES ${trials}(id), data TEXT NOT NULL
    )`)
  ];
}

const preparedStudyDatabases = new WeakSet();

export async function prepareStudySchema(db) {
  if (preparedStudyDatabases.has(db)) return;
  const tableExists = name => db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").bind(name).first();
  if (!await tableExists("study_checkpoints")) await prepareSessionTables(db, tableExists);
  await db.prepare(`CREATE TABLE IF NOT EXISTS study_effort (
    trial_id TEXT PRIMARY KEY REFERENCES study_trials(id), ratings TEXT NOT NULL
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS study_pre (
    trial_id TEXT PRIMARY KEY REFERENCES study_trials(id), recall TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 9)
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS study_human_answers (
    trial_id TEXT PRIMARY KEY REFERENCES study_trials(id), answer TEXT NOT NULL, answered_at TEXT NOT NULL
  )`).run();
  // A second browser can submit the same exposure with a different UUID.
  await db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS study_first_display
    ON study_events (trial_id, json_extract(data, '$.type'))
    WHERE json_extract(data, '$.type') IN ('answer_source_revealed', 'ai_reply_displayed')`).run();
  preparedStudyDatabases.add(db);
}

async function prepareSessionTables(db, tableExists) {
  const legacy = await tableExists("study_sessions");
  const upgrade = legacy ? [
    ...studyTables(db, "_next"),
    db.prepare(`INSERT INTO study_sessions_next (id, participant, enrollment, plan, copy, model, created_at, no_ai_attempt)
      SELECT id, participant, enrollment, plan, copy, model, created_at, no_ai_attempt FROM study_sessions`),
    db.prepare("INSERT INTO study_trials_next SELECT * FROM study_trials"),
    db.prepare("INSERT INTO study_events_next SELECT * FROM study_events"),
    db.prepare("DROP TABLE study_events"),
    db.prepare("DROP TABLE study_trials"),
    db.prepare("DROP TABLE study_sessions"),
    db.prepare("ALTER TABLE study_sessions_next RENAME TO study_sessions"),
    db.prepare("ALTER TABLE study_trials_next RENAME TO study_trials"),
    db.prepare("ALTER TABLE study_events_next RENAME TO study_events")
  ] : studyTables(db);
  try {
    // D1 commits the schema upgrade and all preserved rows together.
    await db.batch([
      ...upgrade,
      db.prepare(`CREATE TABLE study_checkpoints (
        session_id TEXT PRIMARY KEY REFERENCES study_sessions(id),
        trial_id TEXT NOT NULL REFERENCES study_trials(id), data TEXT NOT NULL
      )`)
    ]);
  } catch (error) {
    // Another Worker can finish this upgrade while this request is waiting.
    if (!await tableExists("study_checkpoints")) throw error;
  }
}

// Ratings stay outside the task and the previous ideas used to build model input.
const trialsWithRatings = `SELECT study_trials.*, study_effort.ratings,
    study_pre.recall AS pre_recall, study_pre.rating AS pre_rating,
    study_human_answers.answer AS human_answer, study_human_answers.answered_at AS human_at
  FROM study_trials LEFT JOIN study_effort ON study_effort.trial_id = study_trials.id
  LEFT JOIN study_pre ON study_pre.trial_id = study_trials.id
  LEFT JOIN study_human_answers ON study_human_answers.trial_id = study_trials.id`;
const nowText = () => new Date().toISOString();
// Keep the original database position and trial ID for resumption. A trial that
// already exposed a task retains its answer, source and rating under that task.
function stageNumber(step, name) {
  if (step === 5 && name === "突变") return 6;
  if (step === 6 && name === "反思") return 5;
  return step;
}

function displayStep(row) {
  return row.position >= 7 && (row.step === 5 || row.step === 6)
    ? stageNumber(row.step, JSON.parse(row.task).name) : row.step;
}

function requiresSatisfaction(trial) {
  return trial.source === "A" && displayStep(trial) === 5;
}

function displayMaterials(row) {
  return JSON.parse(row.materials).map(item => {
    const step = stageNumber(item.step, item.activity);
    return step === item.step ? item : { ...item, step, activity: steps[step - 1] };
  }).sort((a, b) => a.step - b.step);
}

function publicTrial(row) {
  const step = displayStep(row);
  return {
    id: row.id, position: row.position, attempt: row.attempt, roundId: row.round_id, step, source: row.source,
    ...(step === row.step ? {} : { originalStep: row.step }),
    requiresSatisfaction: requiresSatisfaction(row),
    task: JSON.parse(row.task), materials: displayMaterials(row), submissionId: row.submission_id,
    humanAnswer: row.human_answer ?? null, humanAt: row.human_at ?? null,
    question: row.question, aiStatus: row.ai_status, aiReply: row.ai_reply, aiError: row.ai_error, aiAt: row.ai_at,
    finalIdea: row.final_idea, recall: row.recall, preRecall: row.pre_recall ?? null,
    effort: row.pre_rating != null ? { ...JSON.parse(row.ratings ?? "{}"), pre: row.pre_rating }
      : row.ratings ? JSON.parse(row.ratings) : null,
    completedAt: row.completed_at
  };
}

async function sessionView(db, session) {
  const [{ results: trials }, { results: events }, checkpoint] = await Promise.all([
    db.prepare(`${trialsWithRatings} WHERE session_id = ? ORDER BY position, attempt`).bind(session.id).all(),
    db.prepare("SELECT trial_id, data FROM study_events WHERE session_id = ? ORDER BY rowid").bind(session.id).all(),
    db.prepare("SELECT trial_id, data FROM study_checkpoints WHERE session_id = ?").bind(session.id).first()
  ]);
  const taskContent = JSON.parse(session.copy);
  taskContent.content.instructions = taskInstructions(taskContent.content.instructions);
  const plan = JSON.parse(session.plan);
  // Unbound sessions have a negative storage key; their original schedule still identifies the enrollment.
  const enrollment = session.enrollment < 0
    ? (plan.cycle - 1) * 36 + Number(plan.scheduleId.slice(1)) : session.enrollment;
  for (const row of trials) {
    if (row.step !== 5 || displayStep(row) !== 6) continue;
    const { sources } = plan.rounds[Math.floor(row.position / 7)];
    [sources[4], sources[5]] = [sources[5], sources[4]];
  }
  const active = trials.filter(row => row.position >= 7 || row.attempt === session.no_ai_attempt);
  return {
    id: session.id, participantId: session.participant, enrollment, runNumber: session.run_number,
    archived: Boolean(session.archived),
    checkpoint: checkpoint ? { ...JSON.parse(checkpoint.data), trialId: checkpoint.trial_id, id: session.id } : null,
    ...plan, model: session.model, taskContent,
    noAiAttempt: session.no_ai_attempt, completed: active.filter(row => row.completed_at).length,
    trials: trials.map(publicTrial), events: events.map(row => ({ ...JSON.parse(row.data), trialId: row.trial_id }))
  };
}

async function nextPosition(db, session) {
  const { count } = await db.prepare(`SELECT COUNT(*) AS count FROM study_trials
    WHERE session_id = ? AND completed_at IS NOT NULL AND (position >= 7 OR attempt = ?)`)
    .bind(session.id, session.no_ai_attempt).first();
  return count;
}

async function openTrial(db, session, position) {
  const roundNumber = Math.floor(position / 7);
  const step = position % 7 + 1;
  const plan = JSON.parse(session.plan);
  const round = plan.rounds[roundNumber];
  const attempt = roundNumber === 0 ? session.no_ai_attempt : 0;
  const taskContent = JSON.parse(session.copy).content;
  const selectedRound = attempt ? { ...round, questionSet: `T0${7 + attempt}` } : round;
  let stage = step;
  const materials = [];
  if (roundNumber) {
    const { results } = await db.prepare(`SELECT step, position, task, final_idea FROM study_trials
      WHERE session_id = ? AND round_id = ? AND completed_at IS NOT NULL ORDER BY step`)
      .bind(session.id, round.id).all();
    const prior = new Map(results.map(row => [displayStep(row), row.final_idea]));
    // A legacy round may already have finished reframing in its fifth slot.
    if (step === 6 && prior.has(6) && !prior.has(5)) stage = 5;
    for (const needed of allowedSteps[stage - 1]) {
      const original = prior.get(needed);
      if (typeof original !== "string" || !original.trim()) {
        return { error: `无法读取本轮第 ${needed} 步已确认的成果。实验暂停，请主试核对。` };
      }
      materials.push({ step: needed, activity: steps[needed - 1], fieldName, text: original });
    }
  }
  const task = stepTask(selectedRound, stage, taskContent);
  if (roundNumber && makeUserText(task, materials, "").length >= maxInputLength) {
    return { error: "本步原始题面与指定成果超过输入上限。实验暂停，请主试核对。" };
  }
  await db.prepare(`INSERT OR IGNORE INTO study_trials (id, session_id, position, attempt, round_id, step, source, task, materials)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(crypto.randomUUID(), session.id, position, attempt, round.id, step, round.sources[step - 1],
      JSON.stringify(task), JSON.stringify(materials)).run();
  const row = await db.prepare(`${trialsWithRatings} WHERE session_id = ? AND position = ? AND attempt = ?`)
    .bind(session.id, position, attempt).first();
  return { row };
}

async function updateAi(db, row, status, answer, error) {
  await db.prepare(`UPDATE study_trials SET ai_status = ?, ai_reply = ?, ai_error = ?, ai_at = ?
    WHERE id = ? AND session_id = ? AND round_id = ? AND step = ? AND submission_id = ? AND ai_status = 'running'
      AND ai_started = ?`)
    .bind(status, answer, error, nowText(), row.id, row.session_id, row.round_id, row.step, row.submission_id, row.ai_started).run();
}

async function runModel(env, session, trial, round, protocol) {
  try {
    const body = {
      model: session.model, store: false,
      max_completion_tokens: session.model === protocol.defaultModel ? 2048 : 450,
      ...(session.model === protocol.defaultModel ? { reasoning_effort: "low" } : {}),
      messages: [
        { role: "system", content: protocol.prompts[round.mode].role },
        { role: "user", content: makeUserText(JSON.parse(trial.task), displayMaterials(trial), trial.question) }
      ]
    };
    const result = await fetch(protocol.modelUrl, {
      method: "POST", signal: AbortSignal.timeout(45000),
      headers: { Authorization: `Bearer ${env.OPENAI_API_KEY.trim()}`, "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    if (!result.ok) throw new Error(`AI 请求失败（HTTP ${result.status}）。`);
    const modelReply = (await result.json())?.choices?.[0]?.message?.content;
    if (typeof modelReply !== "string" || !modelReply.trim()) throw new Error("AI 没有返回有效文字。");
    await updateAi(env.PROMPTS_DB, trial, "answered", modelReply, null);
  } catch (error) {
    const message = error.name === "TimeoutError" ? "AI 请求超时。" :
      (/^AI /.test(error.message) ? error.message : "AI 请求或保存失败。");
    await updateAi(env.PROMPTS_DB, trial, "failed", null, `${message} 问题和分工已保留。`);
  }
}

function textWithin(value, limit) {
  return typeof value === "string" && value.length <= limit;
}

function latestSession(db, enrollment) {
  return db.prepare("SELECT * FROM study_sessions WHERE enrollment = ? ORDER BY run_number DESC LIMIT 1")
    .bind(enrollment).first();
}

async function publishedStudyCopy(protocol) {
  const copy = await protocol.latestContent();
  return { copy, conflicts: auditTaskReferences(copy.content) };
}

function referenceConflict(conflicts, reply) {
  return reply({ error: `已发布题面的引用需由主试确认：${conflicts.join("；")}。`, conflicts }, 409);
}

async function restartSession(db, previous, copy, reply) {
  const id = crypto.randomUUID();
  const nextRun = previous.run_number + 1;
  await db.prepare(`INSERT OR IGNORE INTO study_sessions (id, participant, enrollment, plan, copy, model, created_at, run_number)
    SELECT ?, participant, enrollment, ?, ?, model, ?, ?
    FROM study_sessions AS original WHERE original.id = ? AND NOT EXISTS (
      SELECT 1 FROM study_sessions AS newer
      WHERE newer.enrollment = original.enrollment AND newer.run_number > original.run_number
    )`).bind(id, JSON.stringify(scheduleFor(previous.enrollment, id)), JSON.stringify(copy), nowText(), nextRun, previous.id).run();
  const latest = await latestSession(db, previous.enrollment);
  if (latest.run_number !== nextRun) {
    return reply({ error: "已有更新的实验场次，请返回编号页重新进入。" }, 409);
  }
  return reply(await sessionView(db, latest));
}

const checkpointPhases = new Set(["cpg-intro", "mode-intro", "stage", "resting", "question",
  "initial", "human-thinking", "human-reflection", "human-answer", "ai-response", "final-idea", "recall"]);

function validRating(score, maximum = 9) {
  return Number.isInteger(score) && score >= 1 && score <= maximum;
}

function validEffort(ratings, trial, partial = false) {
  if (!ratings || typeof ratings !== "object" || Array.isArray(ratings)) return false;
  const expected = trial.source === "independent" ? ["noAi"] : partial ? ["pre", "post"] : ["post"];
  if (requiresSatisfaction(trial)) expected.push("satisfaction");
  const fields = Object.keys(ratings);
  return (partial || fields.length === expected.length) && fields.every(key =>
    expected.includes(key) && validRating(ratings[key], key === "satisfaction" ? 7 : 9));
}

function validatedCheckpoint(checkpoint, trial) {
  const { source } = trial;
  if (!checkpointPhases.has(checkpoint?.phase) ||
      !Number.isInteger(checkpoint.seconds) || checkpoint.seconds < 0 || checkpoint.seconds > 90 ||
      ![checkpoint.initial, checkpoint.finalIdea, checkpoint.recall].every(value => textWithin(value, maxInputLength))) {
    return null;
  }
  if (source === "H" && !textWithin(checkpoint.humanAnswer ?? "", maxInputLength)) return null;
  if (!textWithin(checkpoint.preRecall ?? "", maxInputLength)) return null;
  if (checkpoint.effort !== undefined && !validEffort(checkpoint.effort, trial, true)) return null;
  return { phase: checkpoint.phase, seconds: checkpoint.seconds, initial: checkpoint.initial,
    ...(source === "H" ? { humanAnswer: checkpoint.humanAnswer ?? "" } : {}),
    effort: checkpoint.effort, preRecall: checkpoint.preRecall ?? "",
    finalIdea: checkpoint.finalIdea, recall: checkpoint.recall,
    thinkingStarted: Boolean(checkpoint.thinkingStarted), aiStarted: Boolean(checkpoint.aiStarted) };
}

export async function studyRoute(request, env, ctx, protocol) {
  const path = new URL(request.url).pathname;
  const match = /^\/api\/study(?:\/([0-9a-f-]{36})(?:\/(open|question|human|ai|status|save|log|reserve|restart))?)?$/.exec(path);
  const reply = protocol.reply;
  const db = env.PROMPTS_DB;
  if (!match) return reply({ error: "无效的实验地址。" }, 404);
  const [, id, action] = match;
  const body = request.method === "POST" ? await request.json().catch(() => null) : null;

  if (!id) {
    if (request.method !== "POST") return reply({ error: "无效的实验请求。" }, 405);
    const participant = typeof body?.participantId === "string" ? body.participantId.trim() : "";
    const enrollment = body?.enrollment;
    if (!participant || participant.length > 24 || !Number.isSafeInteger(enrollment) || enrollment < 1) {
      return reply({ error: "请填写实验编号与正整数入组序号。" }, 400);
    }
    const existing = await latestSession(db, enrollment);
    if (existing) {
      if (existing.participant !== participant) return reply({ error: "该入组序号已绑定其他实验编号，请主试核对。" }, 409);
      return reply(await sessionView(db, existing));
    }
    const sessionId = crypto.randomUUID();
    const { copy, conflicts } = await publishedStudyCopy(protocol);
    if (conflicts.length) return referenceConflict(conflicts, reply);
    await db.prepare(`INSERT OR IGNORE INTO study_sessions (id, participant, enrollment, plan, copy, model, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(sessionId, participant, enrollment, JSON.stringify(scheduleFor(enrollment, sessionId)),
        JSON.stringify(copy), env.OPENAI_MODEL?.trim() || protocol.defaultModel, nowText()).run();
    const session = await latestSession(db, enrollment);
    if (session.participant !== participant) return reply({ error: "该入组序号已绑定其他实验编号，请主试核对。" }, 409);
    return reply(await sessionView(db, session));
  }

  const session = await db.prepare(`SELECT original.*, EXISTS (
    SELECT 1 FROM study_sessions AS newer
    WHERE newer.enrollment = original.enrollment AND newer.run_number > original.run_number
  ) AS archived FROM study_sessions AS original WHERE original.id = ?`).bind(id).first();
  if (!session) return reply({ error: "找不到此场次。" }, 404);
  if (!action && request.method === "GET") return reply(await sessionView(db, session));
  if (request.method !== "POST" || !body) return reply({ error: "无效的实验请求。" }, 400);
  if (action === "restart" && session.enrollment < 0) return reply({ error: "此场次已解除绑定，请从编号页新建场次。" }, 409);
  if (action === "restart") {
    const { copy, conflicts } = await publishedStudyCopy(protocol);
    if (conflicts.length) return referenceConflict(conflicts, reply);
    return restartSession(db, session, copy, reply);
  }
  if (session.archived && action !== "log") return reply({ error: "此场次已归档，请返回编号页进入最新场次。" }, 409);

  const { position, trialId, submissionId, roundId, step } = body;
  if (!Number.isInteger(position) || position < 0 || position >= 49) return reply({ error: "无效的任务位置。" }, 400);
  if (action === "open") {
    if (position !== await nextPosition(db, session)) return reply({ error: "上一任务尚未归档，请重新载入场次。" }, 409);
    const opened = await openTrial(db, session, position);
    return opened.error ? reply({ error: opened.error }, 409) : reply(publicTrial(opened.row));
  }

  const getTrial = () => db.prepare(`${trialsWithRatings} WHERE id = ? AND session_id = ? AND position = ? AND round_id = ?`)
    .bind(trialId ?? "", id, position, roundId ?? "").first();
  const trial = await getTrial();
  if (!trial || step !== displayStep(trial)) return reply({ error: "场次、轮次或试次不匹配，请重新载入。" }, 409);
  if (action === "log" || action === "save" || action === "reserve") {
    const events = body.events;
    if (!Array.isArray(events) || events.length > 1500 || events.some(event =>
      !/^[a-f\d-]{36}$/.test(event?.id ?? "") || !textWithin(event.type, 70) ||
      !textWithin(event.phase, 70) || !textWithin(event.timestamp, 45))) {
      return reply({ error: "时间标记无法保存，请主试核对。" }, 400);
    }
    const eventsToSave = events.map(({ id: eventId, type, phase, timestamp }) => ({
      id: eventId, type, phase, timestamp
    }));
    const saveMarkers = db.prepare(`INSERT OR IGNORE INTO study_events (id, session_id, trial_id, data)
      SELECT json_extract(value, '$.id'), ?, ?, value FROM json_each(?)`)
      .bind(id, trial.id, JSON.stringify(eventsToSave));
    if (action === "reserve") {
      if (trial.source !== "independent" || trial.completed_at || trial.attempt !== body.attempt ||
          body.attempt !== session.no_ai_attempt || body.attempt >= 2) {
        return reply({ error: "当前场次不能换题重做，请重新载入。" }, 409);
      }
      if (!textWithin(body.recall, 12000) || !validEffort(body.effort, trial, true)) {
        return reply({ error: "换题前的口述或评分无法保存，请核对后重试。" }, 400);
      }

      // One transaction freezes the unfinished trial without counting it as completed.
      // Recheck the attempt inside the transaction so a stale tab cannot replace the draft.
      const activeDraft = `id = ? AND completed_at IS NULL AND attempt = (
        SELECT no_ai_attempt FROM study_sessions WHERE id = ? AND no_ai_attempt < 2
        AND NOT EXISTS (SELECT 1 FROM study_trials WHERE session_id = ? AND position >= 7)
      )`;
      const draft = db.prepare(`UPDATE study_trials SET recall = ? WHERE ${activeDraft}`)
        .bind(body.recall, trial.id, id, id);
      const rating = db.prepare(`INSERT INTO study_effort (trial_id, ratings)
        SELECT id, ? FROM study_trials WHERE ${activeDraft}`)
        .bind(JSON.stringify(body.effort), trial.id, id, id);
      const advance = db.prepare(`UPDATE study_sessions SET no_ai_attempt = no_ai_attempt + 1
        WHERE id = ? AND no_ai_attempt = ? AND EXISTS (SELECT 1 FROM study_trials WHERE ${activeDraft})
        RETURNING *`).bind(id, body.attempt, trial.id, id, id);
      const [, , result] = await db.batch([draft, rating, advance, saveMarkers]);
      const updated = result.results[0];
      return updated ? reply(await sessionView(db, updated)) : reply({ error: "当前任务已变更，请重新载入。" }, 409);
    }
    if (action === "log") {
      if (body.checkpoint === undefined) {
        if (events.length) await saveMarkers.run();
      } else {
        const checkpoint = validatedCheckpoint(body.checkpoint, trial);
        if (!checkpoint) return reply({ error: "当前页面进度无法保存。" }, 400);
        const saveCheckpoint = db.prepare(`INSERT INTO study_checkpoints (session_id, trial_id, data) VALUES (?, ?, ?)
          ON CONFLICT(session_id) DO UPDATE SET trial_id = excluded.trial_id, data = excluded.data`)
          .bind(id, trial.id, JSON.stringify(checkpoint));
        await db.batch([saveMarkers, saveCheckpoint]);
      }
      return reply({ saved: true });
    }
    if (trial.source !== "independent" && (!submissionId || submissionId !== trial.submission_id)) {
      return reply({ error: "归档请求与本题锁定的问题不匹配。" }, 409);
    }
    if (trial.completed_at) return reply(publicTrial(trial));
    if (position !== await nextPosition(db, session) ||
        (position < 7 && trial.attempt !== session.no_ai_attempt)) return reply({ error: "当前任务已变更，请重新载入。" }, 409);
    if (!textWithin(body.recall, 12000) || (trial.source !== "independent" &&
        (!trial.question || !textWithin(body.finalIdea, maxInputLength) || !body.finalIdea.trim())) ||
        (trial.source === "H" && !trial.human_answer) ||
        (trial.source === "A" && trial.ai_status !== "answered")) {
      return reply({ error: "题目、回答或最终想法尚未确认，当前任务不能归档。" }, 409);
    }
    if (requiresSatisfaction(trial) && !validRating(body.effort?.satisfaction, 7)) {
      return reply({ error: "请为反思任务选择 1 至 7 的满意度评分。" }, 400);
    }
    if (!validEffort(body.effort, trial)) {
      return reply({ error: "请为每道心理努力问题选择 1 至 9 的整数评分。" }, 400);
    }
    const saveEffort = db.prepare(`INSERT OR IGNORE INTO study_effort (trial_id, ratings)
      SELECT id, ? FROM study_trials WHERE id = ? AND completed_at IS NOT NULL`)
      .bind(JSON.stringify(body.effort), trial.id);
    const finish = db.prepare(`UPDATE study_trials SET final_idea = ?, recall = ?, completed_at = ?
      WHERE id = ? AND session_id = ? AND completed_at IS NULL
      AND (position >= 7 OR attempt = (SELECT no_ai_attempt FROM study_sessions WHERE id = study_trials.session_id))`)
      .bind(trial.source === "independent" ? null : body.finalIdea, body.recall, nowText(), trial.id, id);
    await db.batch([saveMarkers, finish, saveEffort]);
    const saved = await getTrial();
    return saved.completed_at ? reply(publicTrial(saved)) : reply({ error: "当前任务已变更，请重新载入。" }, 409);
  }

  if (action === "question") {
    if (trial.source === "independent" || !textWithin(body.question, maxInputLength) || !body.question.trim()) {
      return reply({ error: "请输入本题需要回答的一个问题。" }, 400);
    }
    if (!validRating(body.pre) || !textWithin(body.preRecall, maxInputLength)) {
      return reply({ error: "请完成初步构思阶段的 Pre 评分，再提交问题。" }, 400);
    }
    const sameSubmission = row => row.question === body.question &&
      row.pre_recall === body.preRecall && row.pre_rating === body.pre;
    if (trial.question !== null) return sameSubmission(trial)
      ? reply(publicTrial(trial)) : reply({ error: "本题问题和 Pre 记录已锁定，请重新载入。" }, 409);
    if (position !== await nextPosition(db, session)) return reply({ error: "当前任务已变更，请重新载入。" }, 409);
    if (makeUserText(JSON.parse(trial.task), displayMaterials(trial), body.question).length > maxInputLength) {
      return reply({ error: "问题及指定材料超出输入上限。实验暂停，请主试核对。" }, 409);
    }
    const submission = crypto.randomUUID();
    const lock = db.prepare("UPDATE study_trials SET question = ?, submission_id = ? WHERE id = ? AND question IS NULL")
      .bind(body.question, submission, trial.id);
    // Only the submission that locked the question can record the pre-answer measurements.
    const savePre = db.prepare(`INSERT INTO study_pre (trial_id, recall, rating)
      SELECT id, ?, ? FROM study_trials WHERE id = ? AND submission_id = ?`)
      .bind(body.preRecall, body.pre, trial.id, submission);
    await db.batch([lock, savePre]);
    const locked = await getTrial();
    return sameSubmission(locked) ? reply(publicTrial(locked)) : reply({ error: "本题已由另一个页面提交，请重新载入。" }, 409);
  }

  if (action === "human") {
    if (trial.source !== "H" || !trial.question || !submissionId || submissionId !== trial.submission_id) {
      return reply({ error: "本人回答与当前 H 试次的锁定问题不匹配。" }, 409);
    }
    if (!textWithin(body.humanAnswer, maxInputLength) || !body.humanAnswer.trim()) {
      return reply({ error: `请填写本人回答，最多 ${maxInputLength} 字。` }, 400);
    }
    // A retried submit can read back the first answer, but cannot replace it.
    await db.prepare(`INSERT OR IGNORE INTO study_human_answers (trial_id, answer, answered_at)
      SELECT id, ?, ? FROM study_trials WHERE id = ? AND submission_id = ? AND completed_at IS NULL`)
      .bind(body.humanAnswer, nowText(), trial.id, submissionId).run();
    const locked = await getTrial();
    return locked.human_answer === body.humanAnswer
      ? reply(publicTrial(locked))
      : reply({ error: "已有其他页面提交了本人回答，请重新载入场次。" }, 409);
  }

  if (trial.source !== "A" || !trial.question || !submissionId || submissionId !== trial.submission_id) {
    return reply({ error: "AI 仅可处理本题已锁定的问题。" }, 409);
  }
  if (trial.ai_status === "running" && Date.now() - trial.ai_started > 90000) {
    await updateAi(db, trial, "failed", null, "AI 请求中断。问题和分工已保留。");
    return reply(publicTrial(await getTrial()));
  }
  if (action === "status") return reply(publicTrial(trial));
  if (action !== "ai") return reply({ error: "无效的实验操作。" }, 404);

  // A retry must identify the exact failure seen by the participant. Replayed
  // requests and other tabs can only read back a later attempt or its answer.
  const canStart = trial.ai_status === "unused" && body.retryOf === undefined;
  const canRetry = trial.ai_status === "failed" && trial.ai_at && body.retryOf === trial.ai_at;
  if (!canStart && !canRetry) return reply(publicTrial(trial));
  const claimed = await db.prepare(`UPDATE study_trials SET ai_status = 'running', ai_started = ?,
      ai_error = NULL, ai_at = NULL
    WHERE id = ? AND submission_id = ? AND ai_status = ? AND ai_at IS ? RETURNING *`)
    .bind(Date.now(), trial.id, submissionId, trial.ai_status, trial.ai_at).first();
  if (!claimed) return reply(publicTrial(await getTrial()));
  if (!env.OPENAI_API_KEY?.trim()) {
    await updateAi(db, claimed, "failed", null, "AI 服务尚未配置，问题和分工已保留。");
    return reply(publicTrial(await getTrial()));
  }
  const round = JSON.parse(session.plan).rounds[Math.floor(position / 7)];
  const work = runModel(env, session, claimed, round, protocol);
  if (ctx?.waitUntil) {
    ctx.waitUntil(work);
    return reply(publicTrial(claimed), 202);
  }
  await work;
  return reply(publicTrial(await getTrial()));
}

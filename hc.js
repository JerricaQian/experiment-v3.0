"use strict";

const hcSessions = new Map();
const hcPanel = document.createElement("section");
hcPanel.id = "hcPanel";
$("#aiCopy").append(hcPanel);

function hcSession() {
  const key = taskKey();
  if (!hcSessions.has(key)) hcSessions.set(key, { step: 1, stepSeconds: 30, initial: "", initialQueued: false, direction: "", instruction: "", judgment: "", pending: false, error: "" });
  return hcSessions.get(key);
}
function hcRecord(kind, content, task = currentTask()) {
  state.chats.push({ participantId: state.participantId, taskIndex: task.taskIndex, taskKey: taskKey(task), mode: task.condition, stage: task.name, timestamp: beijingTimestamp(), role: "user", kind, content });
}
function renderHc() {
  const session = hcSession();
  const isAc = currentTask().condition === "AC";
  const preparing = state.phase === "collaboration";
  const disabled = session.pending ? "disabled" : "";
  const initialSubmitted = preparing && (session.initialQueued || session.step > 1);
  if (preparing) els.chatHistory.replaceChildren();
  else renderChat();
  const field = (id, label, value) => `<label for="${id}">${label}</label><textarea id="${id}" rows="3" ${disabled}>${escapeHtml(value)}</textarea>`;
  let content;
  if (preparing || session.step === 1) content = `<h3>阶段 1：初步独立思考</h3><p>请先独立思考：根据你目前的理解，写下你认为值得关注的问题。</p><textarea id="hcInitial" rows="3" aria-label="初步想法" ${initialSubmitted ? "disabled" : disabled}>${escapeHtml(session.initial)}</textarea><button class="button button-primary input-action" id="hcSubmit" ${initialSubmitted ? "disabled" : disabled}>${initialSubmitted ? "已提交，点击 → 继续" : "提交初步想法"}</button>`;
  else if (session.step === 2) content = isAc
    ? `<button class="button button-primary input-action" id="hcSubmit" ${disabled}>${session.pending ? "等待 AI 回应…" : "重试 AI 回应"}</button>`
    : `<h3>阶段 2：用户决定协作方向</h3><p class="hc-initial">${escapeHtml(session.initial)}</p>${field("hcDirection", "问题 1：你希望下一步探索什么？", session.direction)}${field("hcInstruction", "问题 2：你希望 AI 具体完成什么？", session.instruction)}<button class="button button-primary input-action" id="hcSubmit" ${disabled}>${session.pending ? "等待 AI 回应…" : "提交指令"}</button>`;
  else content = `<h3>阶段 3：后续独立思考</h3><p>请再次独立思考：${session.skipped ? "你现在如何理解这个问题？请写下你的判断。" : "结合你最初的想法和 AI 的回应，你现在如何理解这个问题？请写下你的判断。"}</p>${field("hcJudgment", "你的判断", session.judgment)}<button class="button button-primary input-action" id="hcSubmit" ${disabled}>保存判断</button>`;
  hcPanel.innerHTML = content + `<p role="status">${escapeHtml(preparing ? "" : session.error)}</p>`;
  const fields = { hcInitial: "initial", hcDirection: "direction", hcInstruction: "instruction", hcJudgment: "judgment" };
  for (const [id, key] of Object.entries(fields)) $("#" + id)?.addEventListener("input", event => { session[key] = event.target.value; });
  $("#hcSubmit").addEventListener("click", submitHc);
}
function beginHcReflection(session, skipped = false) {
  session.step = 3;
  session.stepSeconds = 60;
  session.skipped = skipped;
  session.error = "";
  if (skipped) logAnchor(`${currentTask().condition.toLowerCase()}_collaboration_skipped`);
}
function saveHcJudgment() {
  const session = hcSession();
  const judgment = session.judgment.trim();
  if (!judgment) return false;
  if (session.savedJudgment !== judgment) {
    hcRecord("final_judgment", judgment);
    logAnchor(`${currentTask().condition.toLowerCase()}_judgment_saved`);
    session.savedJudgment = judgment;
  }
  return true;
}
async function submitHc() {
  const session = hcSession();
  if (session.pending) return;
  if (state.phase === "collaboration" && session.step === 1 && !session.initialQueued) {
    recordInitialThought(session);
    session.initialQueued = true;
    renderHc();
    els.next.focus({ preventScroll: true });
    return;
  }
  if (state.phase !== "thinking") return;
  session.error = "";
  if (session.step === 1) {
    const initial = session.initial.trim();
    if (!session.initialQueued) recordInitialThought(session);
    session.initialQueued = false;
    if (currentTask().condition === "AC" && !initial) {
      beginHcReflection(session, true);
      renderHc();
      $("#hcJudgment").focus();
      return;
    }
    session.step = 2;
    renderHc();
    if (currentTask().condition === "AC") await submitHc();
    else $("#hcDirection").focus();
  } else if (session.step === 2) {
    if (currentTask().condition === "HC" && !session.direction.trim() && !session.instruction.trim()) {
      beginHcReflection(session, true);
      renderHc();
      $("#hcJudgment").focus();
      return;
    }
    const task = currentTask(), key = taskKey(), chats = state.chats;
    session.pending = true;
    renderHc();
    try {
      if (!aiApiUrl) throw new Error("AI 服务尚未配置。");
      const content = task.condition === "AC"
        ? `初步想法：${session.initial}`
        : `初步想法：${session.initial}\n探索方向：${session.direction}\n希望 AI 完成的任务：${session.instruction}`;
      const taskPrompt = task.caseHtml ? `${task.prompt}\n${task.caseHtml}` : task.prompt;
      const payload = await requestExperimentApi("ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ condition: task.condition, stage: task.name, stageIndex: task.stageIndex + 1, taskPrompt, participantInput: content, sessionId: state.promptSession.sessionId }) });
      if (!payload.text) throw new Error("AI 未返回文字，请重试。");
      if (state.chats !== chats) return;
      if (task.condition === "HC") hcRecord("collaboration_instruction", content, task);
      chats.push({ participantId: state.participantId, taskIndex: task.taskIndex, taskKey: key, mode: task.condition, stage: task.name, timestamp: beijingTimestamp(), role: "assistant", content: payload.text });
      state.aiUsedTaskIds.add(key);
      beginHcReflection(session);
      updateExportState();
    } catch (error) { session.error = error.message; }
    finally {
      session.pending = false;
      if (state.chats === chats && taskKey() === key && state.phase === "thinking") renderHc();
    }
  } else {
    session.error = saveHcJudgment() ? "判断已保存。" : "已跳过填写。";
    renderHc();
    $("#hcSubmit").focus();
  }
}
function recordInitialThought(session) {
  const initial = session.initial.trim();
  if (initial) hcRecord("initial_thought", initial);
  logAnchor(`${currentTask().condition.toLowerCase()}_initial_submitted`, { fromPhase: state.phase });
}

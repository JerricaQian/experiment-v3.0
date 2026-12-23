"use strict";

const taskSeconds = 90;
const responseLimit = 1500;

function emptySession() {
  return { participantId: "", promptSession: null, rounds: [], roundIndex: 0, stageIndex: 0,
    phase: "resting", nextReserve: 0, timerId: null, anchors: [] };
}

let state = emptySession();
const $ = selector => document.querySelector(selector);
const els = {
  intro: $("#introSection"), workspace: $("#workspace"), form: $("#participantForm"),
  participant: $("#participantId"), participantError: $("#participantError"), headerParticipant: $("#headerParticipant"),
  start: $("#startExperimentButton"), promptSettings: $("#promptSettingsButton"), condition: $("#conditionLabel"),
  workspaceTitle: $("#workspaceTitle"), taskTitle: $("#taskTitle"), taskPrompt: $("#taskPrompt"),
  caseStudy: $("#caseStudy"), caseContent: $("#caseContent"), initialField: $("#initialField"),
  initialInput: $("#initialInput"), humanField: $("#humanField"), initialThought: $("#initialThought"),
  humanAnswer: $("#humanAnswer"), timer: $("#timer"), taskTimer: $("#taskTimer"),
  progress: $("#progressIndicator"), progressBar: $("#progressBar"), stepper: $("#stepper"),
  bell: $("#bellButton"), next: $("#nextButton"), previous: $("#previousButton"), refreshMode: $("#refreshMode"),
  taskPanel: $("#taskPanel"), taskContent: $("#taskContent"), taskStimulus: $("#taskStimulus"),
  fullscreen: $("#fullscreenButton"), completion: $("#completion"), aiCard: $("#aiCard"), aiInitial: $("#aiInitial"),
  aiAnswer: $("#aiAnswer"), sendAi: $("#sendAi"), aiFootnote: $("#aiFootnote"), toast: $("#toast"),
  helpDialog: $("#helpDialog"), restScreen: $("#restScreen")
};

function createAttempt(round, questionSet) {
  return {
    questionSet,
    trials: round.sources.map(source => ({
      source, initial: "", response: "", responseAt: "", finished: false,
      seconds: taskSeconds, thinkingStarted: false, pending: false, aiError: ""
    }))
  };
}

function currentRound() { return state.rounds[state.roundIndex]; }
function currentAttempt() { return currentRound().attempts.at(-1); }
function currentTrial() { return currentAttempt().trials[state.stageIndex]; }
function currentQuestion() { return questionAt(currentAttempt().questionSet, state.stageIndex); }
function modeLabel(mode) { return modes.find(item => item.id === mode).label; }

function beijingTimestamp(value = Date.now()) {
  return new Date(value + 8 * 3600000).toISOString().replace(/Z$/, "+08:00");
}

function toast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  window.clearTimeout(toast.timeout);
  toast.timeout = window.setTimeout(() => els.toast.classList.remove("show"), 2600);
}

function logAnchor(type) {
  state.anchors.push({
    roundIndex: state.roundIndex, attemptIndex: currentRound().attempts.length - 1,
    stageIndex: state.stageIndex, type, phase: state.phase, timestamp: beijingTimestamp()
  });
  $("#headerExport").disabled = false;
}

function renderSteps() {
  const completedByMode = new Map(modes.map(mode => [mode.id, 0]));
  for (const round of state.rounds) {
    const completed = round.attempts.at(-1).trials.filter(trial => trial.finished).length;
    completedByMode.set(round.mode, completedByMode.get(round.mode) + completed);
  }
  const currentMode = currentRound().mode;
  els.stepper.innerHTML = modes.map(({ id, label, taskCount }) => {
    const completed = completedByMode.get(id);
    const style = id === currentMode ? "active" : completed === taskCount ? "done" : "";
    return `<li class="mode-tab ${style}"${id === currentMode ? ' aria-current="step"' : ""}><span>${label}</span><span>${completed} / ${taskCount}</span></li>`;
  }).join("");
  const completed = [...completedByMode.values()].reduce((sum, count) => sum + count, 0);
  els.progress.style.width = `${completed / (state.rounds.length * stages.length) * 100}%`;
  els.progressBar.setAttribute("aria-valuenow", String(completed));
}

function renderTimer() {
  const seconds = currentTrial().seconds;
  const minutes = String(Math.floor(seconds / 60)).padStart(2, "0");
  els.timer.value = `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

function stopTimer() {
  window.clearInterval(state.timerId);
  state.timerId = null;
}

function startTimer() {
  const trial = currentTrial();
  if (trial.finished || trial.pending || trial.seconds === 0) return;
  state.timerId = window.setInterval(() => {
    trial.seconds--;
    renderTimer();
    if (trial.seconds === 0) {
      stopTimer();
      logAnchor("time_up");
    }
  }, 1000);
}

function updateTaskActions() {
  const trial = currentTrial();
  const finalPage = state.phase === "response";
  const initialPage = state.phase === "question";
  const resting = state.phase === "resting";
  const isAi = trial.source === "A";
  els.previous.disabled = resting || trial.pending || trial.finished || (isAi && Boolean(trial.response));
  els.next.disabled = trial.pending || (finalPage && isAi && !trial.response);
  const action = resting ? "结束静息并展示题目"
    : initialPage ? "提交初步想法"
    : trial.finished ? "返回完成页" : "完成当前任务";
  els.next.title = action;
  els.next.setAttribute("aria-label", action);
  els.refreshMode.disabled = trial.pending || state.nextReserve >= reserveQuestionSets.length || trial.finished;
  els.sendAi.disabled = trial.pending || Boolean(trial.response);
  els.sendAi.classList.toggle("is-hidden", Boolean(trial.response));
  els.sendAi.textContent = trial.pending ? "AI 正在回答…" : trial.aiError ? "重试 AI 回答" : "生成 AI 回答";
  els.aiFootnote.textContent = trial.aiError;
}

function renderTask() {
  const round = currentRound();
  const trial = currentTrial();
  const question = currentQuestion();
  const resting = state.phase === "resting";
  const answering = state.phase === "response";
  const aiPage = answering && trial.source === "A";
  const label = modeLabel(round.mode);
  const modeTask = (round.modeRound - 1) * stages.length + state.stageIndex + 1;
  const total = modes.find(mode => mode.id === round.mode).taskCount;
  els.workspaceTitle.textContent = label;
  els.condition.textContent = `第 ${state.roundIndex + 1} / ${state.rounds.length} 轮 · 本模式第 ${modeTask} / ${total} 项`;
  els.taskTitle.textContent = question.name;
  els.taskPrompt.textContent = question.prompt;
  els.caseStudy.classList.toggle("is-hidden", !question.caseText);
  els.caseContent.textContent = question.caseText;
  els.taskPanel.setAttribute("aria-labelledby", resting ? "restScreen" : aiPage ? "aiTitle" : "taskTitle");
  els.restScreen.classList.toggle("is-hidden", !resting);
  els.taskStimulus.classList.toggle("is-hidden", resting || aiPage);
  els.taskTimer.classList.toggle("is-concealed", resting || aiPage);
  els.aiCard.classList.toggle("is-hidden", !aiPage);
  els.initialField.classList.toggle("is-hidden", answering);
  els.humanField.classList.toggle("is-hidden", !answering || aiPage);
  els.initialInput.disabled = resting || answering;
  els.initialInput.value = trial.initial;
  els.humanAnswer.disabled = !answering || aiPage || trial.finished;
  els.humanAnswer.value = trial.source === "H" ? trial.response : "";
  els.initialThought.textContent = trial.initial;
  els.aiInitial.textContent = trial.initial;
  els.aiAnswer.textContent = aiPage ? trial.response : "";
  els.taskStimulus.scrollTop = 0;
  els.aiCard.scrollTop = 0;
  renderTimer();
  renderSteps();
  updateTaskActions();
}

function enterPhase(phase, anchor) {
  stopTimer();
  state.phase = phase;
  logAnchor(anchor);
  if (phase !== "resting") {
    const trial = currentTrial();
    if (!trial.thinkingStarted) {
      trial.thinkingStarted = true;
      logAnchor("thinking_started");
    }
    startTimer();
    els.toast.classList.remove("show");
  }
  renderTask();
  const target = phase === "question" ? els.initialInput
    : phase === "response" && currentTrial().source === "H" ? els.humanAnswer
    : els.next.disabled ? els.sendAi : els.next;
  target.focus({ preventScroll: true });
}

function advanceTask() {
  const trial = currentTrial();
  if (trial.pending) return;
  if (trial.finished) {
    completeExperiment();
    return;
  }
  if (state.phase === "resting") {
    enterPhase("question", "rest_ended");
    return;
  }
  if (state.phase === "question") {
    if (!trial.initial.trim()) {
      toast("请先填写初步想法。");
      els.initialInput.focus();
      return;
    }
    logAnchor("initial_submitted");
    enterPhase("response", trial.source === "H" ? "human_response_opened" : "ai_response_opened");
    return;
  }
  if (!trial.response.trim()) {
    if (trial.source === "H") {
      toast("请先填写进一步思考后的回答。");
      els.humanAnswer.focus();
    }
    return;
  }
  stopTimer();
  trial.finished = true;
  logAnchor("thinking_ended");
  logAnchor("trial_completed");
  if (state.stageIndex < stages.length - 1) {
    state.stageIndex++;
  } else if (state.roundIndex < state.rounds.length - 1) {
    state.roundIndex++;
    state.stageIndex = 0;
  } else {
    completeExperiment();
    return;
  }
  enterPhase("resting", "rest_started");
}

function previousStep() {
  if (els.previous.disabled) return;
  const phase = state.phase === "response" ? "question" : "resting";
  enterPhase(phase, "step_back");
}

function repeatRound() {
  if (els.refreshMode.disabled) return;
  logAnchor("round_replaced");
  const round = currentRound();
  const replacement = reserveQuestionSets[state.nextReserve++];
  round.attempts.push(createAttempt(round, replacement));
  state.stageIndex = 0;
  enterPhase("resting", "rest_started");
}

function aiInput() {
  const trial = currentTrial();
  const prior = currentAttempt().trials.slice(0, state.stageIndex)
    .map((item, index) => `${stages[index].name}（${item.source}）：${item.response.trim()}`).join("\n");
  return [`当前题目的初步想法：\n${trial.initial.trim() || "未填写"}`, prior && `此前活动的记录：\n${prior}`]
    .filter(Boolean).join("\n\n").slice(0, 12000);
}

async function sendAiMessage() {
  const trial = currentTrial();
  if (trial.source !== "A" || state.phase !== "response" || trial.pending || trial.response) return;
  const session = state;
  const question = currentQuestion();
  trial.pending = true;
  trial.aiError = "";
  stopTimer();
  logAnchor("ai_requested");
  updateTaskActions();
  try {
    const payload = await requestExperimentApi("ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(45000),
      body: JSON.stringify({
        condition: currentRound().mode, stage: question.name, stageIndex: state.stageIndex + 1,
        taskPrompt: [question.prompt, question.caseText && `Keep 案例：\n${question.caseText}`].filter(Boolean).join("\n\n"),
        participantInput: aiInput(), sessionId: state.promptSession.sessionId
      })
    });
    if (typeof payload.text !== "string" || !payload.text.trim()) throw new Error("AI 未返回文字，请重试。");
    if (state !== session) return;
    trial.response = payload.text.trim();
    trial.responseAt = beijingTimestamp();
    logAnchor("ai_answered");
  } catch (error) {
    if (state !== session) return;
    trial.aiError = error.name === "TimeoutError" ? "AI 回答超时，请重试。" : error.message || "AI 请求失败，请重试。";
    logAnchor("ai_failed");
  } finally {
    if (state === session) {
      trial.pending = false;
      els.aiAnswer.textContent = trial.response;
      updateTaskActions();
      startTimer();
      (trial.response ? els.next : els.sendAi).focus({ preventScroll: true });
    }
  }
}

function setPointerHidden(hidden) {
  els.taskContent.classList.toggle("pointer-hidden", hidden);
}

function toggleFullscreen() {
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  } else if (document.fullscreenEnabled) {
    document.documentElement.requestFullscreen().catch(() => toast("浏览器未进入全屏，可使用浏览器的全屏功能。"));
  } else {
    toast("当前浏览器需手动进入全屏。");
  }
}

async function startExperiment(event) {
  event.preventDefault();
  const id = els.participant.value.trim();
  if (!id) {
    els.participantError.textContent = "请输入实验编号后继续。";
    els.participant.focus();
    return;
  }
  if (els.start.disabled) return;
  els.start.disabled = els.participant.disabled = els.promptSettings.disabled = true;
  els.start.textContent = "正在锁定版本…";
  els.participantError.textContent = "";
  const requestedFullscreen = document.fullscreenEnabled && !document.fullscreenElement;
  if (requestedFullscreen) toggleFullscreen();
  try {
    const session = await requestExperimentApi("prompt-session?protocol=cpg", {
      method: "POST", signal: AbortSignal.timeout(12000)
    });
    if (typeof session.sessionId !== "string" || !Number.isSafeInteger(session.version) || session.version < 1) {
      throw new Error("服务未返回有效版本。");
    }
    if (session.protocol !== "cpg") throw new Error("C／P／G 实验服务正在更新，请稍后重试。");
    state.promptSession = session;
  } catch (error) {
    els.participantError.textContent = `无法锁定本场提示词版本。 ${error.message}`;
    if (requestedFullscreen && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    return;
  } finally {
    els.start.disabled = els.participant.disabled = els.promptSettings.disabled = false;
    els.start.textContent = "进入实验";
  }

  state.participantId = id;
  state.rounds = createExperimentPlan(id).map(round => ({
    ...round, attempts: [createAttempt(round, round.questionSet)]
  }));
  els.headerParticipant.textContent = id;
  els.intro.classList.add("is-hidden");
  els.workspace.classList.remove("is-hidden");
  document.body.classList.add("is-experiment");
  setPointerHidden(true);
  els.fullscreen.classList.remove("is-hidden");
  els.promptSettings.classList.add("is-hidden");
  enterPhase("resting", "rest_started");
}

function resetToHome() {
  stopTimer();
  state = emptySession();
  document.body.classList.remove("is-experiment");
  setPointerHidden(false);
  els.fullscreen.classList.add("is-hidden");
  els.promptSettings.classList.remove("is-hidden");
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  els.headerParticipant.textContent = "未开始";
  els.participant.value = "";
  els.workspace.classList.add("is-hidden");
  els.completion.classList.add("is-hidden");
  els.intro.classList.remove("is-hidden");
  $("#headerExport").disabled = true;
  els.participant.focus();
}

function exportData() {
  if (!state.anchors.length) return;
  const lines = [
    "设计认知实验记录", `被试编号：${state.participantId}`,
    `本场提示词版本（C / P / G）：v${state.promptSession.version}`,
    `导出时间：${beijingTimestamp()}`, "时间使用 ISO 8601 北京时间（UTC+8）",
    "回答来源：H = 本人进一步思考，A = AI 回答", "", "【分配表】"
  ];
  state.rounds.forEach((round, index) => {
    lines.push(`第 ${index + 1} 轮 · ${modeLabel(round.mode)} · ${round.questionSet.id} ${round.questionSet.name} · ${stages.map((stage, i) => `${stage.name} ${round.sources[i]}`).join(" / ")}`);
  });
  state.rounds.forEach((round, roundIndex) => {
    round.attempts.forEach(({ questionSet, trials }, attemptIndex) => {
      trials.forEach((trial, stageIndex) => {
        const anchors = state.anchors.filter(anchor => anchor.roundIndex === roundIndex &&
          anchor.attemptIndex === attemptIndex && anchor.stageIndex === stageIndex);
        if (!anchors.length) return;
        const question = questionAt(questionSet, stageIndex);
        const status = attemptIndex < round.attempts.length - 1 ? "换题前记录" : trial.finished ? "已完成" : "未完成";
        lines.push("", "========================================",
          `第 ${roundIndex + 1} 轮 · ${modeLabel(round.mode)} · 题组 ${questionSet.id} ${questionSet.name} · 尝试 ${attemptIndex + 1}（${status}）`,
          `${stageIndex + 1} · ${question.name} · 回答来源 ${trial.source}`, `题干：${question.prompt}`, "", "【时间锚点】");
        anchors.forEach(anchor => lines.push(`${anchor.timestamp}  ${anchor.type} · ${anchor.phase}`));
        lines.push("", "【初步想法】", trial.initial, "", trial.source === "A" ? "【AI 回答】" : "【本人进一步思考】");
        if (trial.responseAt) lines.push(trial.responseAt);
        lines.push(trial.response);
      });
    });
  });
  const blob = new Blob(["\uFEFF", lines.join("\n")], { type: "text/plain;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `fieldwork-${state.participantId}.txt`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 0);
  toast("已导出排程、时间标记及回答 TXT");
}

function completeExperiment() {
  els.workspace.classList.add("is-hidden");
  els.completion.classList.remove("is-hidden");
  $("#completionSummary").textContent = `已完成 ${state.rounds.length * stages.length} 项任务。请导出记录交给实验员。`;
  setPointerHidden(false);
}

els.form.addEventListener("submit", startExperiment);
els.initialInput.maxLength = els.humanAnswer.maxLength = responseLimit;
els.initialInput.addEventListener("input", () => {
  const trial = currentTrial();
  trial.initial = els.initialInput.value;
  trial.response = trial.responseAt = "";
});
els.humanAnswer.addEventListener("input", () => {
  const trial = currentTrial();
  trial.response = els.humanAnswer.value;
  trial.responseAt = beijingTimestamp();
});
$("#headerExport").addEventListener("click", exportData);
$("#completionExport").addEventListener("click", exportData);
$("#returnHome").addEventListener("click", resetToHome);
$("#returnLastTask").addEventListener("click", () => {
  els.completion.classList.add("is-hidden");
  els.workspace.classList.remove("is-hidden");
  setPointerHidden(true);
  renderTask();
  els.next.focus({ preventScroll: true });
});
els.fullscreen.addEventListener("click", toggleFullscreen);
document.addEventListener("fullscreenchange", () => {
  els.fullscreen.textContent = document.fullscreenElement ? "退出全屏" : "全屏";
});
els.bell.addEventListener("pointerdown", event => {
  if (event.pointerType === "mouse") event.preventDefault();
});
els.bell.addEventListener("click", () => logAnchor("bell_pressed"));
els.previous.addEventListener("click", previousStep);
els.refreshMode.addEventListener("click", repeatRound);
els.next.addEventListener("click", advanceTask);
els.sendAi.addEventListener("click", sendAiMessage);

function blocksTaskPointer(target) {
  return els.taskContent.classList.contains("pointer-hidden") &&
    els.taskContent.contains(target) && !target.closest(".voice-field, textarea, label[for], .input-action");
}
document.addEventListener("click", event => {
  const mouseClick = event.detail > 0 && event.pointerType !== "touch";
  const hiddenPointerClick = mouseClick && blocksTaskPointer(event.target);
  const repeatedTaskClick = mouseClick && event.detail > 1 && event.target.closest(".task-actions button:not(#bellButton)");
  if (!hiddenPointerClick && !repeatedTaskClick) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);
els.taskContent.addEventListener("pointerdown", event => {
  if (event.pointerType !== "touch" && blocksTaskPointer(event.target)) event.preventDefault();
}, true);
document.addEventListener("keydown", event => {
  if (event.repeat || !state.participantId || els.workspace.classList.contains("is-hidden")) return;
  if (event.key === "F2") {
    event.preventDefault();
    setPointerHidden(!els.taskContent.classList.contains("pointer-hidden"));
  }
  if (event.key === "Escape") setPointerHidden(false);
  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || els.helpDialog.open ||
      event.target.closest("input, textarea, [contenteditable], select")) return;
  if (event.key === "ArrowRight") {
    event.preventDefault();
    advanceTask();
  } else if (event.key === "ArrowLeft") {
    event.preventDefault();
    previousStep();
  }
});
$("#helpButton").addEventListener("click", () => els.helpDialog.showModal());
$("#closeHelp").addEventListener("click", () => els.helpDialog.close());

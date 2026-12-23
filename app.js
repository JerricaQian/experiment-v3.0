"use strict";

const taskSeconds = 90;
const responseLimit = 1500;
const timedPhases = new Set(["thinking", "initial", "human-response", "ai-response"]);
const phaseLabels = {
  question: "查看题目", thinking: "开始思考", recall: "进入口述回顾",
  initial: "填写初步想法", "human-response": "提交并继续思考", "ai-response": "进入 AI 回答"
};
const phaseAnchors = {
  question: "rest_ended", thinking: "independent_thinking_opened", recall: "oral_recall_shown",
  initial: "initial_opened", "human-response": "human_response_opened", "ai-response": "ai_response_opened"
};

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
  caseStudy: $("#caseStudy"), caseTitle: $("#caseTitle"), caseContent: $("#caseContent"),
  questionView: $("#questionView"), thinkingInstruction: $("#thinkingInstruction"), oralRecall: $("#oralRecall"),
  initialField: $("#initialField"),
  initialInput: $("#initialInput"), humanField: $("#humanField"), initialThought: $("#initialThought"),
  humanAnswer: $("#humanAnswer"), timer: $("#timer"), taskTimer: $("#taskTimer"),
  progress: $("#progressIndicator"), progressBar: $("#progressBar"), stepper: $("#stepper"),
  bell: $("#bellButton"), next: $("#nextButton"), nextLabel: $("#nextLabel"), previous: $("#previousButton"), refreshMode: $("#refreshMode"),
  taskPanel: $("#taskPanel"), taskContent: $("#taskContent"), taskStimulus: $("#taskStimulus"),
  fullscreen: $("#fullscreenButton"), completion: $("#completion"), aiCard: $("#aiCard"),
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
function currentPath() { return trialPath(currentRound().mode, currentTrial().source); }
function nextPhase() {
  const path = currentPath();
  return path[path.indexOf(state.phase) + 1];
}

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
  const progress = modes.map(mode => {
    const rounds = state.rounds.map((round, index) => ({ ...round, index })).filter(round => round.mode === mode.id);
    const completed = rounds.reduce((sum, round) => sum + round.attempts.at(-1).trials.filter(trial => trial.finished).length, 0);
    return { ...mode, rounds, completed };
  });
  const headers = stages.map(stage =>
    `<th scope="col"><span class="stage-full">${stage.name}</span><span class="stage-short" aria-hidden="true">${stage.shortName}</span></th>`
  ).join("");
  const groups = progress.map(({ id, label, taskCount, rounds, completed }) => {
    const rows = rounds.map(({ index, attempts }, rowIndex) => {
      const active = index === state.roundIndex;
      const heading = rowIndex === 0
        ? `<th scope="rowgroup" rowspan="${rounds.length}" class="plan-mode"><span>${label}</span><span>${completed} / ${taskCount}</span></th>`
        : "";
      const cells = attempts.at(-1).trials.map((trial, stageIndex) => {
        const current = active && stageIndex === state.stageIndex;
        const source = id === "no-ai" ? "solo" : trial.source.toLowerCase();
        const sourceLabel = { solo: "独立思考", h: "H 本人回答", a: "A AI 回答" }[source];
        const labelText = `${stages[stageIndex].name}，${sourceLabel}，${trial.finished ? "已完成" : current ? "当前任务" : "待进行"}`;
        const letter = source === "solo" ? "·" : trial.source;
        return `<td${current ? ' aria-current="step"' : ""} aria-label="${labelText}" title="${labelText}">
          <span class="plan-pill source-${source}${current ? " is-current" : ""}${trial.finished ? " is-done" : ""}" aria-hidden="true">${letter}${trial.finished ? "<small>✓</small>" : ""}</span>
        </td>`;
      }).join("");
      return `<tr class="${active ? "active-round" : ""}">${heading}<th scope="row">第 ${index + 1} 轮</th>${cells}</tr>`;
    }).join("");
    return `<tbody>${rows}</tbody>`;
  }).join("");
  els.stepper.innerHTML = `<thead><tr><th scope="col">模式</th><th scope="col">轮次</th>${headers}</tr></thead>${groups}`;
  const completed = progress.reduce((sum, mode) => sum + mode.completed, 0);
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
  const aiPage = state.phase === "ai-response";
  els.previous.disabled = state.phase === "resting" || trial.pending || trial.finished || (aiPage && Boolean(trial.response));
  els.next.disabled = trial.pending || (aiPage && !trial.response);
  els.nextLabel.textContent = trial.finished ? "返回完成页" : phaseLabels[nextPhase()] || "完成任务";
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
  const phase = state.phase;
  const resting = phase === "resting";
  const aiPage = phase === "ai-response";
  const initialPage = phase === "initial";
  const humanPage = phase === "human-response";
  const questionPage = phase === "question" || phase === "thinking";
  const label = modeLabel(round.mode);
  const modeTask = (round.modeRound - 1) * stages.length + state.stageIndex + 1;
  const total = modes.find(mode => mode.id === round.mode).taskCount;
  els.workspaceTitle.textContent = label;
  els.condition.textContent = `第 ${state.roundIndex + 1} / ${state.rounds.length} 轮 · 本模式第 ${modeTask} / ${total} 项`;
  els.taskTitle.textContent = question.name;
  els.taskPrompt.textContent = question.prompt;
  els.caseStudy.classList.toggle("is-hidden", !question.caseText);
  els.caseTitle.textContent = question.caseTitle ? `参考案例 · ${question.caseTitle}` : "";
  els.caseContent.textContent = question.caseText;
  const titles = { resting: "restScreen", initial: "initialTitle", "human-response": "humanTitle", "ai-response": "aiTitle", recall: "recallTitle" };
  els.taskPanel.setAttribute("aria-labelledby", titles[phase] || "taskTitle");
  els.restScreen.classList.toggle("is-hidden", !resting);
  els.taskStimulus.classList.toggle("is-hidden", resting || aiPage);
  els.questionView.classList.toggle("is-hidden", !questionPage);
  els.thinkingInstruction.classList.toggle("is-hidden", phase !== "thinking");
  els.oralRecall.classList.toggle("is-hidden", phase !== "recall");
  els.taskTimer.classList.toggle("is-concealed", !timedPhases.has(phase) || aiPage);
  els.aiCard.classList.toggle("is-hidden", !aiPage);
  els.initialField.classList.toggle("is-hidden", !initialPage);
  els.humanField.classList.toggle("is-hidden", !humanPage);
  els.initialInput.disabled = !initialPage;
  els.initialInput.value = trial.initial;
  els.humanAnswer.disabled = !humanPage || trial.finished;
  els.humanAnswer.value = humanPage ? trial.response : "";
  els.initialThought.textContent = trial.initial;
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
  if (timedPhases.has(phase)) {
    const trial = currentTrial();
    if (!trial.thinkingStarted) {
      trial.thinkingStarted = true;
      logAnchor("thinking_started");
    }
    startTimer();
    els.toast.classList.remove("show");
  }
  renderTask();
  const inputByPhase = { initial: els.initialInput, "human-response": els.humanAnswer, "ai-response": els.sendAi };
  (inputByPhase[phase] || els.next).focus({ preventScroll: true });
}

function advanceTask() {
  const trial = currentTrial();
  if (els.next.disabled) return;
  if (trial.finished) {
    completeExperiment();
    return;
  }

  const phase = state.phase;
  if (phase === "initial" && !trial.initial.trim()) {
    toast("请先填写初步想法。");
    els.initialInput.focus();
    return;
  }
  if (phase === "human-response" && !trial.response.trim()) {
    toast("请先填写进一步思考后的回答。");
    els.humanAnswer.focus();
    return;
  }
  const next = nextPhase();
  if (next) {
    if (phase === "initial") logAnchor("initial_submitted");
    if (phase === "thinking") logAnchor("thinking_ended");
    enterPhase(next, phaseAnchors[next]);
    return;
  }

  stopTimer();
  trial.finished = true;
  if (phase !== "recall") logAnchor("thinking_ended");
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
  const path = currentPath();
  enterPhase(path[path.indexOf(state.phase) - 1], "step_back");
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
  const prior = currentAttempt().trials.slice(0, state.stageIndex)
    .flatMap((item, index) => item.response.trim() ? [`${stages[index].name}（${item.source}）：${item.response.trim()}`] : []).join("\n");
  return prior ? `此前活动的回答按产生顺序列在下方，当前回答请以本轮题目为准。\n${prior}`.slice(0, 12000) : "";
}

async function sendAiMessage() {
  const trial = currentTrial();
  if (trial.source !== "A" || state.phase !== "ai-response" || trial.pending || trial.response) return;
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
        taskPrompt: [question.prompt, question.caseText && `参考案例 · ${question.caseTitle}\n${question.caseText}`].filter(Boolean).join("\n\n"),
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
    "回答来源：独立思考 = 口述回顾，H = 本人进一步思考，A = AI 回答", "", "【分配表】"
  ];
  state.rounds.forEach((round, index) => {
    lines.push(`第 ${index + 1} 轮 · ${modeLabel(round.mode)} · ${round.questionSet.id} ${round.questionSet.name} · ${stages.map((stage, i) => `${stage.name} ${round.mode === "no-ai" ? "独立思考" : round.sources[i]}`).join(" / ")}`);
  });
  state.rounds.forEach((round, roundIndex) => {
    round.attempts.forEach(({ questionSet, trials }, attemptIndex) => {
      trials.forEach((trial, stageIndex) => {
        const anchors = state.anchors.filter(anchor => anchor.roundIndex === roundIndex &&
          anchor.attemptIndex === attemptIndex && anchor.stageIndex === stageIndex);
        if (!anchors.length) return;
        const question = questionAt(questionSet, stageIndex);
        const status = attemptIndex < round.attempts.length - 1 ? "换题前记录" : trial.finished ? "已完成" : "未完成";
        const independent = round.mode === "no-ai";
        const sourceLabel = independent ? "独立思考" : trial.source;
        lines.push("", "========================================",
          `第 ${roundIndex + 1} 轮 · ${modeLabel(round.mode)} · 题组 ${questionSet.id} ${questionSet.name} · 尝试 ${attemptIndex + 1}（${status}）`,
          `${stageIndex + 1} · ${question.name} · 回答来源 ${sourceLabel}`, `题干：${question.prompt}`);
        if (question.caseText) lines.push(`参考案例 · ${question.caseTitle}`, question.caseText);
        lines.push("", "【时间锚点】");
        anchors.forEach(anchor => lines.push(`${anchor.timestamp}  ${anchor.type} · ${anchor.phase}`));
        if (independent) return;
        if (trial.source === "H") lines.push("", "【初步想法】", trial.initial);
        lines.push("", trial.source === "A" ? "【AI 回答】" : "【本人进一步思考】");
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
      event.target.closest("input, textarea, [contenteditable], select, .plan-scroll")) return;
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

"use strict";

const taskSeconds = 90;
const responseLimit = 1500;
const timedPhases = new Set(["initial", "human-thinking", "ai-response", "final-idea"]);
const phaseAnchors = {
  "cpg-intro": "cpg_intro_shown", "mode-intro": "mode_intro_shown",
  stage: "stage_shown", resting: "rest_started", question: "rest_ended", recall: "oral_recall_shown",
  initial: "initial_opened", "human-thinking": "human_thinking_opened",
  "ai-response": "ai_response_opened", "final-idea": "final_idea_opened"
};

function emptySession() {
  return { participantId: "", promptSession: null, rounds: [], roundIndex: 0, stageIndex: 0,
    phase: "resting", nextReserve: 0, timerId: null, anchors: [], hasUnexportedRecords: false };
}

let state = emptySession();
const $ = selector => document.querySelector(selector);
const els = {
  intro: $("#introSection"), workspace: $("#workspace"), form: $("#participantForm"),
  participant: $("#participantId"), participantError: $("#participantError"), headerParticipant: $("#headerParticipant"),
  start: $("#startExperimentButton"), promptSettings: $("#promptSettingsButton"), taskContentButton: $("#taskContentButton"), condition: $("#conditionLabel"),
  workspaceTitle: $("#workspaceTitle"), taskPrompt: $("#taskPrompt"),
  promptBox: $("#promptBox"), taskCase: $("#taskCase"), roundIntro: $("#roundIntro"),
  questionBellHint: $("#questionBellHint"), modeQuestionHint: $("#modeQuestionHint"), recallBellHint: $("#recallBellHint"),
  stageView: $("#stageView"), stageTitle: $("#stageTitle"), questionView: $("#questionView"),
  oralRecall: $("#oralRecall"), taskReview: $("#taskReview"),
  initialField: $("#initialField"),
  initialInput: $("#initialInput"), humanThinking: $("#humanThinking"), initialThought: $("#initialThought"),
  finalField: $("#finalField"), finalIdea: $("#finalIdea"), timer: $("#timer"), taskTimer: $("#taskTimer"),
  progress: $("#progressIndicator"), progressBar: $("#progressBar"), stepper: $("#stepper"),
  bell: $("#bellButton"), next: $("#nextButton"), previous: $("#previousButton"), refreshMode: $("#refreshMode"),
  taskPanel: $("#taskPanel"), taskContent: $("#taskContent"), taskStimulus: $("#taskStimulus"),
  fullscreen: $("#fullscreenButton"), exit: $("#exitButton"), completion: $("#completion"), aiCard: $("#aiCard"),
  aiAnswer: $("#aiAnswer"), aiInstruction: $("#aiInstruction"), sendAi: $("#sendAi"), aiFootnote: $("#aiFootnote"), toast: $("#toast"),
  helpDialog: $("#helpDialog"), exitDialog: $("#exitDialog"), restScreen: $("#restScreen")
};

function createAttempt(round, questionSet) {
  return {
    questionSet,
    trials: round.sources.map(source => ({
      source, initial: "",
      aiReply: "", aiReplyAt: "", finalIdea: "", finalIdeaAt: "", recall: "", recallAt: "",
      seconds: taskSeconds, thinkingStarted: false, finished: false, pending: false, aiError: ""
    }))
  };
}

function currentRound() { return state.rounds[state.roundIndex]; }
function currentAttempt() { return currentRound().attempts.at(-1); }
function currentTrial() { return currentAttempt().trials[state.stageIndex]; }
function currentText() { return state.promptSession.taskContent.content; }
function currentQuestion() { return questionAt(currentAttempt().questionSet, state.stageIndex, currentText()); }
function modeLabel(mode) { return modes.find(item => item.id === mode).label; }
function currentPath() {
  const pages = trialPath(currentRound().mode, currentTrial().source);
  if (state.stageIndex !== 0) return pages;
  const opening = state.roundIndex === 1 && currentRound().attempts.length === 1
    ? ["cpg-intro", "mode-intro"] : ["mode-intro"];
  return [...opening, ...pages];
}
function isTimedPhase(phase) {
  return timedPhases.has(phase) || (phase === "question" && currentRound().mode === "no-ai");
}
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
  if (state.anchors.length) state.hasUnexportedRecords = true;
  state.anchors.push({
    roundIndex: state.roundIndex, attemptIndex: currentRound().attempts.length - 1,
    stageIndex: state.stageIndex, type, phase: state.phase, timestamp: beijingTimestamp()
  });
  $("#headerExport").disabled = false;
}

function escapeHtml(value) {
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return value.replace(/[&<>"']/g, character => entities[character]);
}

function renderSteps() {
  const progress = modes.map(mode => {
    const rounds = state.rounds.map((round, index) => ({ ...round, index })).filter(round => round.mode === mode.id);
    const completed = rounds.reduce((sum, round) => sum + round.attempts.at(-1).trials.filter(trial => trial.finished).length, 0);
    return { ...mode, rounds, completed };
  });
  const stageNames = currentText().stages;
  const headers = stages.map((stage, index) => {
    const name = stageNames[index];
    const shortName = name === stage.name ? stage.shortName : Array.from(name).slice(0, 2).join("");
    return `<th scope="col"><span class="stage-full">${escapeHtml(name)}</span><span class="stage-short" aria-hidden="true">${escapeHtml(shortName)}</span></th>`;
  }).join("");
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
        const labelText = escapeHtml(`${stageNames[stageIndex]}，${sourceLabel}，${trial.finished ? "已完成" : current ? "当前任务" : "待进行"}`);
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
  els.previous.disabled = state.phase === currentPath()[0] || trial.pending || trial.finished;
  els.next.disabled = trial.pending || (aiPage && !trial.aiReply);
  els.refreshMode.disabled = trial.pending || state.nextReserve >= reserveQuestionSets.length || trial.finished;
  const answered = Boolean(trial.aiReply);
  els.sendAi.disabled = trial.pending || answered;
  els.sendAi.classList.toggle("is-hidden", answered);
  els.aiInstruction.classList.toggle("is-hidden", !answered);
  const copy = currentText().instructions;
  els.sendAi.textContent = trial.pending ? copy.waitingAi : trial.aiError ? copy.retryAi : copy.sendAi;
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
  const finalPage = phase === "final-idea";
  const recallPage = phase === "recall";
  const copy = currentText().instructions;
  const modeHint = round.mode === "no-ai" ? "" : copy[`mode${round.mode}`];
  const introPage = phase === "mode-intro" || phase === "cpg-intro";
  const label = phase === "cpg-intro" ? "CPG" : modeLabel(round.mode);
  const modeTask = (round.modeRound - 1) * stages.length + state.stageIndex + 1;
  const total = modes.find(mode => mode.id === round.mode).taskCount;
  els.workspaceTitle.textContent = label;
  els.condition.textContent = `第 ${state.roundIndex + 1} / ${state.rounds.length} 轮 · 本模式第 ${modeTask} / ${total} 项`;
  els.stageTitle.textContent = question.name;
  els.taskPrompt.textContent = question.prompt;
  els.taskCase.textContent = question.caseText;
  els.taskCase.classList.toggle("is-hidden", !question.caseText);
  els.promptBox.classList.toggle("case-prompt", Boolean(question.caseText));
  els.questionBellHint.textContent = copy.questionBellHint;
  els.modeQuestionHint.textContent = modeHint;
  els.modeQuestionHint.classList.toggle("is-hidden", !modeHint);
  els.recallBellHint.textContent = copy.recallBellHint;
  els.roundIntro.textContent = phase === "cpg-intro" ? copy.cpgIntro : modeHint || copy.noAiIntro;
  els.roundIntro.classList.toggle("is-hidden", !introPage);
  const titles = { "mode-intro": "roundIntro", "cpg-intro": "roundIntro", stage: "stageTitle", resting: "restScreen", question: "taskPrompt",
    initial: "initialTitle", "human-thinking": "humanTitle", "ai-response": "aiTitle",
    "final-idea": "finalTitle", recall: "recallTitle" };
  els.taskPanel.setAttribute("aria-labelledby", titles[phase]);
  els.restScreen.classList.toggle("is-hidden", !resting);
  els.taskStimulus.classList.toggle("is-hidden", resting || aiPage);
  els.stageView.classList.toggle("is-hidden", phase !== "stage");
  els.questionView.classList.toggle("is-hidden", phase !== "question");
  els.oralRecall.classList.toggle("is-hidden", !recallPage);
  els.taskTimer.classList.toggle("is-concealed", !isTimedPhase(phase) || aiPage);
  els.aiCard.classList.toggle("is-hidden", !aiPage);
  els.initialField.classList.toggle("is-hidden", !initialPage);
  els.humanThinking.classList.toggle("is-hidden", phase !== "human-thinking");
  els.finalField.classList.toggle("is-hidden", !finalPage);
  els.initialInput.disabled = !initialPage || Boolean(trial.aiReply);
  els.initialInput.value = trial.initial;
  els.finalIdea.disabled = !finalPage || trial.finished;
  els.finalIdea.value = trial.finalIdea;
  els.taskReview.disabled = !recallPage || trial.finished;
  els.taskReview.value = trial.recall;
  els.initialThought.textContent = trial.initial;
  els.aiAnswer.textContent = aiPage ? trial.aiReply : "";
  els.taskStimulus.scrollTop = 0;
  els.aiCard.scrollTop = 0;
  renderTimer();
  renderSteps();
  updateTaskActions();
}

function enterPhase(phase, anchor = phaseAnchors[phase]) {
  stopTimer();
  state.phase = phase;
  logAnchor(anchor);
  if (isTimedPhase(phase)) {
    const trial = currentTrial();
    if (!trial.thinkingStarted) {
      trial.thinkingStarted = true;
      logAnchor("thinking_started");
    }
    startTimer();
    els.toast.classList.remove("show");
  }
  renderTask();
  const inputByPhase = { initial: els.initialInput, "ai-response": els.sendAi, "final-idea": els.finalIdea, recall: els.taskReview };
  const control = inputByPhase[phase];
  (control && !control.disabled ? control : els.next).focus({ preventScroll: true });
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
    toast(currentText().instructions.initialRequired);
    els.initialInput.focus();
    return;
  }
  if (phase === "final-idea" && !trial.finalIdea.trim()) {
    toast(currentText().instructions.finalRequired);
    els.finalIdea.focus();
    return;
  }
  const next = nextPhase();
  if (next) {
    if (phase === "initial") logAnchor("initial_submitted");
    if (phase === "final-idea") logAnchor("final_idea_submitted");
    if (next === "recall") logAnchor("thinking_ended");
    enterPhase(next);
    return;
  }

  stopTimer();
  trial.finished = true;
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
  enterPhase(currentPath()[0]);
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
  enterPhase(currentPath()[0]);
}

function aiInput() {
  const prior = currentAttempt().trials.slice(0, state.stageIndex)
    .flatMap((item, index) => {
      const answer = (item.source === "A" ? item.aiReply : item.finalIdea).trim();
      return answer ? [`${currentText().stages[index]}（${item.source}）：${answer}`] : [];
    }).join("\n");
  const initial = `本题初步想法：\n${currentTrial().initial.trim()}`;
  const context = prior ? `\n\n此前活动的回答（供参考）：\n${prior}` : "";
  return (initial + context).slice(0, 12000);
}

async function sendAiMessage() {
  const trial = currentTrial();
  if (state.phase !== "ai-response" || !trial.initial.trim() || trial.pending || trial.aiReply) return;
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
        taskPrompt: fullQuestionText(question),
        participantInput: aiInput(), sessionId: state.promptSession.sessionId
      })
    });
    if (typeof payload.text !== "string" || !payload.text.trim()) throw new Error("AI 未返回文字，请重试。");
    if (state !== session) return;
    trial.aiReply = payload.text.trim();
    trial.aiReplyAt = beijingTimestamp();
    logAnchor("ai_answered");
  } catch (error) {
    if (state !== session) return;
    trial.aiError = error.name === "TimeoutError" ? "AI 回答超时，请重试。" : error.message || "AI 请求失败，请重试。";
    logAnchor("ai_failed");
  } finally {
    if (state === session) {
      trial.pending = false;
      els.aiAnswer.textContent = trial.aiReply;
      updateTaskActions();
      startTimer();
      (trial.aiReply ? els.next : els.sendAi).focus({ preventScroll: true });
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
  els.start.disabled = els.participant.disabled = els.promptSettings.disabled = els.taskContentButton.disabled = true;
  els.start.textContent = "正在锁定版本…";
  els.participantError.textContent = "";
  const requestedFullscreen = document.fullscreenEnabled && !document.fullscreenElement;
  if (requestedFullscreen) toggleFullscreen();
  try {
    const session = await requestExperimentApi("prompt-session?protocol=cpg&content=1", {
      method: "POST", signal: AbortSignal.timeout(12000)
    });
    if (typeof session.sessionId !== "string" || !Number.isSafeInteger(session.version) || session.version < 1) {
      throw new Error("服务未返回有效版本。");
    }
    if (session.protocol !== "cpg") throw new Error("C／P／G 实验服务正在更新，请稍后重试。");
    if (!Number.isSafeInteger(session.taskContent?.version) || !session.taskContent.content?.instructions?.noAiIntro) {
      throw new Error("题目与引导语服务正在更新，请稍后重试。");
    }
    state.promptSession = session;
  } catch (error) {
    els.participantError.textContent = `无法锁定本场实验版本。 ${error.message}`;
    if (requestedFullscreen && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    return;
  } finally {
    els.start.disabled = els.participant.disabled = els.promptSettings.disabled = els.taskContentButton.disabled = false;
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
  els.exit.classList.remove("is-hidden");
  els.promptSettings.classList.add("is-hidden");
  els.taskContentButton.classList.add("is-hidden");
  for (const id of ["initialTitle", "humanTitle", "aiTitle", "aiInstruction", "finalTitle", "recallTitle"]) {
    document.getElementById(id).textContent = currentText().instructions[id];
  }
  enterPhase(currentPath()[0]);
}

function resetToHome() {
  stopTimer();
  state = emptySession();
  document.body.classList.remove("is-experiment");
  setPointerHidden(false);
  els.fullscreen.classList.add("is-hidden");
  els.exit.classList.add("is-hidden");
  els.promptSettings.classList.remove("is-hidden");
  els.taskContentButton.classList.remove("is-hidden");
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  els.headerParticipant.textContent = "未开始";
  els.participant.value = "";
  els.workspace.classList.add("is-hidden");
  els.completion.classList.add("is-hidden");
  els.intro.classList.remove("is-hidden");
  els.toast.classList.remove("show");
  $("#headerExport").disabled = true;
  els.participant.focus();
}

function exitExperiment() {
  if (!state.hasUnexportedRecords) {
    resetToHome();
    return;
  }
  els.exitDialog.returnValue = "";
  els.exitDialog.showModal();
}

function exportData() {
  if (!state.anchors.length) return;
  const lines = [
    "设计认知实验记录", `被试编号：${state.participantId}`,
    `本场提示词版本（C / P / G）：v${state.promptSession.version}`,
    `本场题目与引导语版本：v${state.promptSession.taskContent.version}`,
    `导出时间：${beijingTimestamp()}`, "时间使用 ISO 8601 北京时间（UTC+8）",
    "回答来源：独立思考 = 口述回顾，H = 本人进一步思考，A = AI 回答", "", "【分配表】"
  ];
  state.rounds.forEach((round, index) => {
    lines.push(`第 ${index + 1} 轮 · ${modeLabel(round.mode)} · ${round.questionSet.id} · ${currentText().stages.map((name, i) => `${name} ${round.mode === "no-ai" ? "独立思考" : round.sources[i]}`).join(" / ")}`);
  });
  state.rounds.forEach((round, roundIndex) => {
    round.attempts.forEach(({ questionSet, trials }, attemptIndex) => {
      trials.forEach((trial, stageIndex) => {
        const anchors = state.anchors.filter(anchor => anchor.roundIndex === roundIndex &&
          anchor.attemptIndex === attemptIndex && anchor.stageIndex === stageIndex);
        if (!anchors.length) return;
        const question = questionAt(questionSet, stageIndex, currentText());
        const status = attemptIndex < round.attempts.length - 1 ? "换题前记录" : trial.finished ? "已完成" : "未完成";
        const independent = round.mode === "no-ai";
        const sourceLabel = independent ? "独立思考" : trial.source;
        lines.push("", "========================================",
          `第 ${roundIndex + 1} 轮 · ${modeLabel(round.mode)} · 题组 ${questionSet.id} · 尝试 ${attemptIndex + 1}（${status}）`,
          `${stageIndex + 1} · ${question.name} · 回答来源 ${sourceLabel}`, `题干：${question.prompt}`);
        if (question.caseText) lines.push(`案例：\n${question.caseText}`);
        lines.push("", "【时间锚点】");
        anchors.forEach(anchor => lines.push(`${anchor.timestamp}  ${anchor.type} · ${anchor.phase}`));
        if (!independent) {
          lines.push("", "【初步想法】", trial.initial);
          if (trial.source === "A") {
            lines.push("", "【AI 回答】");
            if (trial.aiReplyAt) lines.push(trial.aiReplyAt);
            lines.push(trial.aiReply);
          }
          lines.push("", "【最终想法】");
          if (trial.finalIdeaAt) lines.push(trial.finalIdeaAt);
          lines.push(trial.finalIdea);
        }
        lines.push("", "【口述回顾】");
        if (trial.recallAt) lines.push(trial.recallAt);
        lines.push(trial.recall);
      });
    });
  });
  const blob = new Blob(["\uFEFF", lines.join("\n")], { type: "text/plain;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `fieldwork-${state.participantId}.txt`;
  link.click();
  state.hasUnexportedRecords = false;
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
els.initialInput.maxLength = els.finalIdea.maxLength = els.taskReview.maxLength = responseLimit;
els.initialInput.addEventListener("input", () => {
  const trial = currentTrial();
  trial.initial = els.initialInput.value;
  state.hasUnexportedRecords = true;
  trial.aiError = "";
});
els.finalIdea.addEventListener("input", () => {
  const trial = currentTrial();
  trial.finalIdea = els.finalIdea.value;
  state.hasUnexportedRecords = true;
  trial.finalIdeaAt = trial.finalIdea.trim() ? beijingTimestamp() : "";
});
els.taskReview.addEventListener("input", () => {
  const trial = currentTrial();
  trial.recall = els.taskReview.value;
  state.hasUnexportedRecords = true;
  trial.recallAt = trial.recall.trim() ? beijingTimestamp() : "";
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
els.exit.addEventListener("click", exitExperiment);
els.exitDialog.addEventListener("close", () => {
  if (els.exitDialog.returnValue === "exit") resetToHome();
});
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
const enterFields = new Set([els.initialInput, els.finalIdea, els.taskReview]);
const arrowButtons = new Map([
  ["ArrowLeft", els.previous],
  ["ArrowRight", els.next],
  ["ArrowUp", els.bell],
  ["ArrowDown", els.bell]
]);
document.addEventListener("keydown", event => {
  if (!state.participantId || els.workspace.classList.contains("is-hidden") ||
      document.body.classList.contains("site-locked") || event.isComposing || event.keyCode === 229 || event.defaultPrevented) return;
  if (event.key === "F2" && !event.repeat) {
    event.preventDefault();
    setPointerHidden(!els.taskContent.classList.contains("pointer-hidden"));
  }
  if (event.key === "Escape") setPointerHidden(false);

  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || els.helpDialog.open || els.exitDialog.open) return;
  const target = event.target;
  if (event.key === "Enter") {
    if (enterFields.has(target) && !target.readOnly) {
      event.preventDefault();
      if (!event.repeat) els.next.click();
    } else if (state.phase === "ai-response" && (target === els.sendAi || target === document.body)) {
      event.preventDefault();
      if (!event.repeat) els.sendAi.click();
    } else if (event.repeat && els.taskPanel.contains(target)) {
      event.preventDefault();
    }
    return;
  }
  if (target.closest("input, textarea, [contenteditable], select, .plan-scroll")) return;
  const button = arrowButtons.get(event.key);
  if (!button) return;
  event.preventDefault();
  if (!event.repeat) button.click();
});
$("#helpButton").addEventListener("click", () => els.helpDialog.showModal());
$("#closeHelp").addEventListener("click", () => els.helpDialog.close());

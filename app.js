"use strict";

const taskSeconds = 90;
const effortQuestions = [
  { key: "noAi", label: "NO AI", question: "在刚才独立完成设计任务的思考过程中，你投入了多少心理努力？" },
  { key: "pre", label: "Pre", question: "在刚才形成初步想法和准备提问的思考过程中，你投入了多少心理努力？" },
  { key: "post", label: "Post", question: "在刚才获得回答后继续构思的过程中，你投入了多少心理努力？" }
];
const effortAnchors = { 1: "极低", 5: "中等", 9: "极高" };

const satisfactionAnchors = { 1: "非常不满意", 4: "一般", 7: "非常满意" };

const responseLimit = 1500;
const timedPhases = new Set(["initial", "human-reflection", "human-answer", "ai-response", "final-idea"]);
const phaseAnchors = {
  "cpg-intro": "cpg_intro_shown", "mode-intro": "mode_intro_shown",
  stage: "stage_shown", resting: "rest_started", question: "rest_ended", recall: "oral_recall_shown",
  "human-answer": "human_answer_opened",
  initial: "initial_opened", "human-reflection": "human_reflection_opened",
  "ai-response": "ai_response_opened", "final-idea": "final_idea_opened"
};

function emptySession() {
  return { participantId: "", study: null, busy: false, rounds: [], roundIndex: 0, stageIndex: 0,
    phase: "resting", timerId: null, anchors: [], hasUnexportedRecords: false };
}

let state = emptySession();
const $ = selector => document.querySelector(selector);
const els = {
  intro: $("#introSection"), workspace: $("#workspace"), form: $("#participantForm"),
  participant: $("#participantId"), enrollment: $("#enrollmentNumber"), studyStatus: $("#studyStatus"), participantError: $("#participantError"), headerParticipant: $("#headerParticipant"),
  start: $("#startExperimentButton"), promptSettings: $("#promptSettingsButton"), taskContentButton: $("#taskContentButton"), condition: $("#conditionLabel"),
  workspaceTitle: $("#workspaceTitle"), taskPrompt: $("#taskPrompt"),
  promptBox: $("#promptBox"), taskCase: $("#taskCase"), roundIntro: $("#roundIntro"),
  questionBellHint: $("#questionBellHint"), modeQuestionHint: $("#modeQuestionHint"), recallBellHint: $("#recallBellHint"),
  stageView: $("#stageView"), stageTitle: $("#stageTitle"), questionView: $("#questionView"),
  oralRecall: $("#oralRecall"), taskReview: $("#taskReview"), effortScale: $("#effortScale"),
  initialField: $("#initialField"),
  initialInput: $("#initialInput"),
  humanField: $("#humanField"), humanInput: $("#humanInput"),
  finalField: $("#finalField"), finalIdea: $("#finalIdea"), timer: $("#timer"), taskTimer: $("#taskTimer"),
  progress: $("#progressIndicator"), progressBar: $("#progressBar"), stepper: $("#stepper"),
  bell: $("#bellButton"), next: $("#nextButton"), previous: $("#previousButton"), refreshMode: $("#refreshMode"),
  taskPanel: $("#taskPanel"), taskContent: $("#taskContent"), taskStimulus: $("#taskStimulus"),
  fullscreen: $("#fullscreenButton"), exit: $("#exitButton"), completion: $("#completion"), responseCard: $("#responseCard"),
  responseTitle: $("#responseTitle"), responseText: $("#responseText"), aiInstruction: $("#aiInstruction"), responseBellHint: $("#responseBellHint"), aiActions: $("#aiActions"), sendAi: $("#sendAi"), aiFootnote: $("#aiFootnote"), toast: $("#toast"),
  helpDialog: $("#helpDialog"), exitDialog: $("#exitDialog"), reentryDialog: $("#reentryDialog"), restScreen: $("#restScreen")
};

function createAttempt(round, questionSet) {
  return {
    questionSet,
    trials: round.sources.map(source => ({
      source, initial: "", preRecall: "",
      humanAnswer: "", humanAnswerAt: "",
      aiReply: "", aiReplyAt: "", finalIdea: "", finalIdeaAt: "", recall: "", recallAt: "", effort: {},
      seconds: taskSeconds, thinkingStarted: false, finished: false, pending: false, aiError: ""
    }))
  };
}

function currentRound() { return state.rounds[state.roundIndex]; }
function currentAttempt() { return currentRound().attempts.at(-1); }
function currentTrial() { return currentAttempt().trials[state.stageIndex]; }
function currentText() { return state.study.taskContent.content; }
function currentQuestion() { return currentTrial().record.task; }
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

function createAnchor(type, timestamp) {
  return { id: crypto.randomUUID(), trialId: currentTrial().record.id, type, phase: state.phase, timestamp };
}

function logAnchor(type, timestamp = beijingTimestamp()) {
  if (state.anchors.length) state.hasUnexportedRecords = true;
  state.anchors.push(createAnchor(type, timestamp));
  $("#headerExport").disabled = false;
  rememberStudy();
}

let responseObserver;

function observeResponseDisplay() {
  responseObserver?.disconnect();
  responseObserver = null;
  const phase = state.phase;
  if ((phase !== "human-reflection" && phase !== "ai-response") ||
      document.visibilityState !== "visible" || els.helpDialog.open || els.exitDialog.open ||
      document.body.classList.contains("site-locked")) return;

  const trial = currentTrial();
  if (trial.finished || !trial.record.submissionId) return;
  const seen = new Set(eventsForTrial(trial).map(event => event.type));
  const targets = new Map();
  if (!seen.has("answer_source_revealed")) targets.set(els.responseTitle, "answer_source_revealed");
  // The empty AI reply is display:none. It becomes observable when the reply is rendered.
  if (phase === "ai-response" && !seen.has("ai_reply_displayed")) {
    targets.set(els.responseText, "ai_reply_displayed");
  }
  if (!targets.size) return;

  const observer = new IntersectionObserver(entries => {
    if (responseObserver !== observer || state.phase !== phase || currentTrial() !== trial ||
        document.visibilityState !== "visible" || els.helpDialog.open || els.exitDialog.open) return;
    let recorded = false;
    for (const entry of entries) {
      const type = targets.get(entry.target);
      if (!type || !entry.isIntersecting || entry.intersectionRect.width <= 0 ||
          entry.intersectionRect.height <= 0 || !entry.target.textContent.trim()) continue;
      if (type === "ai_reply_displayed" && !trial.aiReply) continue;
      // Use the rendering sample time, even if callback delivery was delayed.
      logAnchor(type, beijingTimestamp(Math.round(performance.timeOrigin + entry.time)));
      targets.delete(entry.target);
      observer.unobserve(entry.target);
      recorded = true;
    }
    if (recorded) {
      void saveEvents(trial).catch(() => { /* The checkpoint and archive keep the same event IDs. */ });
    }
  }, { threshold: [0, 0.001] });
  responseObserver = observer;
  for (const target of targets.keys()) observer.observe(target);
}

function displayLabel(type, trial) {
  if (type === "answer_source_revealed") {
    return trial.source === "H" ? "回答来源揭露 · H · 本人回答" : "回答来源揭露 · A · AI 回答";
  }
  if (type === "ai_reply_displayed") return "AI 回复正文显示 · A";
  return "";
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
  const headers = stages.map((_, index) => {
    const name = publishedStage(index);
    return `<th scope="col" class="stage-heading">${escapeHtml(name)}</th>`;
  }).join("");
  const groups = progress.map(({ id, label, taskCount, rounds, completed }) => {
    const rows = rounds.map(({ index, number, attempts }, rowIndex) => {
      const active = index === state.roundIndex;
      const heading = rowIndex === 0
        ? `<th scope="rowgroup" rowspan="${rounds.length}" class="plan-mode"><span>${label}</span><span>${completed} / ${taskCount}</span></th>`
        : "";
      const cells = attempts.at(-1).trials.map((trial, stageIndex) => {
        const current = active && stageIndex === state.stageIndex;
        const source = number ? trial.source.toLowerCase() : "solo";
        const sourceLabel = number ? { h: "H 本人回答", a: "A AI 回答" }[source] : "独立思考";
        const name = publishedStage(stageIndex);
        const labelText = escapeHtml(`${name}，${sourceLabel}，${trial.finished ? "已完成" : current ? "当前任务" : "待进行"}`);
        const letter = source === "solo" ? "·" : trial.source;
        return `<td${current ? ' aria-current="step"' : ""} aria-label="${labelText}" title="${labelText}">
          <span class="plan-pill source-${source}${current ? " is-current" : ""}${trial.finished ? " is-done" : ""}" aria-hidden="true">${letter}${trial.finished ? "<small>✓</small>" : ""}</span>
        </td>`;
      }).join("");
      return `<tr class="${active ? "active-round" : ""}">${heading}<th scope="row">${number ? `第 ${number} 轮` : "独立阶段"}</th>${cells}</tr>`;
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
    rememberStudy();
    if (trial.seconds === 0) {
      stopTimer();
      logAnchor("time_up");
    }
  }, 1000);
}

function updateTaskActions() {
  const trial = currentTrial();
  const aiPage = state.phase === "ai-response";
  els.previous.disabled = state.busy || state.phase === currentPath()[0] || trial.pending || trial.finished;
  els.next.disabled = state.busy || trial.pending || (aiPage && !trial.aiReply);
  els.bell.disabled = state.busy;
  const lockedPre = state.phase === "initial" && Boolean(trial.record.submissionId);
  els.initialInput.disabled = state.phase !== "initial" || state.busy || lockedPre;
  els.taskReview.disabled = !["initial", "recall", "final-idea"].includes(state.phase) || state.busy || trial.finished || lockedPre;
  els.finalIdea.disabled = state.phase !== "final-idea" || state.busy || trial.finished;
  for (const group of els.effortScale.querySelectorAll("fieldset")) {
    group.disabled = state.busy || trial.finished || lockedPre;
  }
  els.humanInput.disabled = state.phase !== "human-answer" || state.busy || trial.finished || Boolean(trial.record.humanAnswer);
  const independent = currentRound().number === 0;
  els.refreshMode.classList.toggle("is-hidden", !independent);
  els.refreshMode.disabled = state.busy || state.study.noAiAttempt >= reserveQuestionSets.length || trial.finished;
  const reflection = state.phase === "human-reflection";
  const answered = Boolean(trial.aiReply);
  const failed = trial.record.aiStatus === "failed";
  els.sendAi.disabled = reflection || trial.pending || answered;
  els.sendAi.classList.toggle("is-hidden", answered);
  els.aiActions.classList.toggle("is-hidden", reflection);
  for (const hint of [els.aiInstruction, els.responseBellHint]) {
    hint.classList.toggle("is-hidden", !reflection && !answered);
  }
  const copy = currentText().instructions;
  els.sendAi.textContent = trial.pending ? copy.waitingAi : trial.recovering ? copy.retryAi :
    failed ? "重新请求" : copy.sendAi;
  els.aiFootnote.textContent = trial.aiError.replace("，请主试处理。", "。");
}

function satisfactionQuestion(mode) {
  return currentText().instructions[`satisfaction${mode}`];
}

function renderEffortScale(trial) {
  const keyForPage = trial.source === "independent" ? "noAi" : state.phase === "initial" ? "pre" : "post";
  const effort = effortQuestions.find(item => item.key === keyForPage);
  const groups = [ratingField(trial, effort, 9, effortAnchors)];
  if (effort.key === "post" && trial.record.requiresSatisfaction) {
    groups.push(ratingField(trial, {
      key: "satisfaction", label: "满意度", question: satisfactionQuestion(currentRound().mode)
    }, 7, satisfactionAnchors));
  }
  els.effortScale.replaceChildren(...groups);
}

function ratingField(trial, { key, label, question }, maximum, anchors) {
  const field = document.createElement("fieldset");
  field.dataset.rating = key;
  field.disabled = trial.finished || state.busy;
  const title = document.createElement("legend");
  if (trial.source !== "independent") {
    const prefix = document.createElement("strong");
    prefix.textContent = label;
    title.append(prefix);
  }
  title.append(question);
  const choices = document.createElement("div");
  choices.className = "effort-options";
  for (let score = 1; score <= maximum; score++) {
    const option = document.createElement("label");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = key;
    radio.value = String(score);
    radio.setAttribute("aria-keyshortcuts", String(score));
    radio.checked = trial.effort[key] === score;
    radio.required = true;
    const number = document.createElement("span");
    number.textContent = String(score);
    option.append(radio, number);
    if (anchors[score]) {
      const caption = document.createElement("small");
      caption.textContent = anchors[score];
      option.append(caption);
    }
    choices.append(option);
  }
  field.append(title, choices);
  return field;
}

function missingRating() {
  return [...els.effortScale.querySelectorAll("fieldset")].find(group =>
    !group.disabled && !group.querySelector("input:checked"));
}

function focusMissingEffort() {
  const missing = missingRating();
  if (!missing) return false;
  missing.scrollIntoView({ block: "nearest" });
  missing.querySelector("input").focus({ preventScroll: true });
  const maximum = missing.querySelectorAll("input").length;
  toast(`请按数字键 1–${maximum} 或点击量表评分。`);
  return true;
}

function renderTask() {
  const round = currentRound();
  const trial = currentTrial();
  const question = currentQuestion();
  const phase = state.phase;
  const resting = phase === "resting";
  const aiPage = phase === "ai-response";
  const reflection = phase === "human-reflection";
  const responsePage = aiPage || reflection;
  const initialPage = phase === "initial";
  const finalPage = phase === "final-idea";
  const prePage = initialPage && (!trial.record.submissionId || trial.record.preRecall != null);
  const recallPage = prePage || finalPage || phase === "recall";
  els.taskStimulus.classList.toggle("cpg-writing", prePage || finalPage);
  els.taskStimulus.classList.toggle("with-satisfaction", finalPage && trial.record.requiresSatisfaction);
  const copy = currentText().instructions;
  const modeIntro = round.mode === "no-ai" ? "" : copy[`mode${round.mode}`];
  const questionHint = round.mode === "no-ai" ? "" : copy[`questionHint${round.mode}`] ?? modeIntro;
  const introPage = phase === "mode-intro" || phase === "cpg-intro";
  const label = phase === "cpg-intro" ? "CPG" : modeLabel(round.mode);
  els.workspaceTitle.textContent = label;
  els.condition.textContent = round.number
    ? `${state.study.scheduleId} · 第 ${round.number} / 6 轮 · 题号 ${(round.number - 1) * 7 + state.stageIndex + 1}`
    : "独立阶段 · No AI";
  els.stageTitle.textContent = publishedStage(state.stageIndex);
  els.taskPrompt.textContent = question.prompt;
  els.taskCase.textContent = question.caseText;
  els.taskCase.classList.toggle("is-hidden", !question.caseText);
  els.promptBox.classList.toggle("case-prompt", Boolean(question.caseText));
  renderEmphasis(els.questionBellHint, copy.questionBellHint);
  renderEmphasis(els.modeQuestionHint, questionHint);
  els.modeQuestionHint.classList.toggle("is-hidden", !questionHint);
  els.recallBellHint.textContent = copy.recallBellHint;
  $("#recallTitle").textContent = finalPage || prePage ? copy.cpgRecallTitle : copy.recallTitle;
  if (introPage) renderEmphasis(els.roundIntro, phase === "cpg-intro" ? copy.cpgIntro : modeIntro || copy.noAiIntro);
  els.roundIntro.classList.toggle("is-hidden", !introPage);
  const titles = { "mode-intro": "roundIntro", "cpg-intro": "roundIntro", stage: "stageTitle", resting: "restScreen", question: "taskPrompt",
    initial: "initialTitle", "human-reflection": "responseTitle", "human-answer": "humanInputTitle",
    "ai-response": "responseTitle",
    "final-idea": "finalTitle", recall: "recallTitle" };
  els.taskPanel.setAttribute("aria-labelledby", titles[phase]);
  els.restScreen.classList.toggle("is-hidden", !resting);
  els.taskStimulus.classList.toggle("is-hidden", resting || responsePage);
  els.stageView.classList.toggle("is-hidden", phase !== "stage");
  els.questionView.classList.toggle("is-hidden", phase !== "question");
  els.oralRecall.classList.toggle("is-hidden", !recallPage);
  els.effortScale.classList.toggle("is-hidden", !recallPage);
  if (recallPage) renderEffortScale(trial);
  els.taskTimer.classList.toggle("is-concealed", !isTimedPhase(phase) || responsePage);
  els.responseCard.classList.toggle("is-hidden", !responsePage);
  els.initialField.classList.toggle("is-hidden", !initialPage);
  els.humanField.classList.toggle("is-hidden", phase !== "human-answer");
  $("#humanInputTitle").textContent = copy.humanInputTitle;
  els.humanInput.value = trial.humanAnswer;
  els.finalField.classList.toggle("is-hidden", !finalPage);
  els.initialInput.value = trial.initial;
  els.finalIdea.value = trial.finalIdea;
  els.taskReview.value = prePage ? trial.preRecall : trial.recall;
  if (responsePage) {
    els.responseTitle.textContent = reflection ? copy.humanResponseTitle : copy.aiTitle;
    els.aiInstruction.textContent = reflection ? copy.humanReflectionTitle : copy.aiInstruction;
    els.responseText.textContent = reflection ? trial.record.question : trial.aiReply;
    els.responseBellHint.textContent = copy.aiBellHint;
  } else {
    els.responseText.textContent = "";
  }
  els.taskStimulus.scrollTop = 0;
  els.responseCard.scrollTop = 0;
  renderTimer();
  renderSteps();
  updateTaskActions();
  observeResponseDisplay();
}

function focusTask(phase) {
  const control = phase === "ai-response" ? els.sendAi :
    phase === "human-answer" ? els.humanInput : els.taskReview;
  (control && !control.disabled ? control : els.next).focus({ preventScroll: true });
}

function showPhase(phase) {
  if (isTimedPhase(phase)) startTimer();
  renderTask();
  focusTask(phase);
  rememberStudy();
}

function enterPhase(phase, anchor = phaseAnchors[phase]) {
  stopTimer();
  state.phase = phase;
  logAnchor(anchor);
  if (phase === "initial" && !currentTrial().record.submissionId && !eventsForTrial(currentTrial()).some(event => event.type === "pre_recall_shown")) {
    logAnchor("pre_recall_shown");
  }
  if (phase === "final-idea" && !eventsForTrial(currentTrial()).some(event => event.type === "oral_recall_shown")) {
    logAnchor("oral_recall_shown");
  }
  if (isTimedPhase(phase) && !currentTrial().thinkingStarted) {
    currentTrial().thinkingStarted = true;
    logAnchor("thinking_started");
  }
  if (isTimedPhase(phase)) els.toast.classList.remove("show");
  showPhase(phase);
}

function studyError(message) {
  els.studyStatus.textContent = message;
  els.studyStatus.classList.toggle("is-hidden", !message);
}

async function runStudyAction(operation) {
  if (state.busy) return;
  const session = state;
  state.busy = true;
  studyError("");
  stopTimer();
  updateTaskActions();
  try {
    await operation();
  } catch (error) {
    if (state === session) {
      studyError(`${error.message} 当前任务已保留，请主试处理或重试保存。`);
      rememberStudy();
    }
  } finally {
    if (state === session) {
      state.busy = false;
      updateTaskActions();
      focusTask(state.phase);
    }
  }
}

async function advanceTask() {
  const trial = currentTrial();
  if (els.next.disabled) return;
  if (trial.finished && positionOfTrial() === 48) {
    completeExperiment();
    return;
  }
  const phase = state.phase;
  if (phase === "initial" && !trial.initial.trim()) {
    toast(currentText().instructions.initialRequired);
    els.initialInput.focus();
    return;
  }
  if (phase === "human-answer" && !trial.humanAnswer.trim()) {
    toast(currentText().instructions.humanRequired);
    els.humanInput.focus();
    return;
  }
  if (phase === "final-idea" && !trial.finalIdea.trim()) {
    toast(currentText().instructions.finalRequired);
    els.finalIdea.focus();
    return;
  }
  const needsPre = phase === "initial" && !trial.record.submissionId;
  if ((needsPre || phase === "final-idea" || phase === "recall") && !trial.finished && focusMissingEffort()) return;
  const next = nextPhase();
  if (next) {
    if (needsPre) {
      await runStudyAction(async () => {
        updateTrial(trial, await studyAction("question", { ...trialData(trial), question: trial.initial,
          preRecall: trial.preRecall, pre: trial.effort.pre }));
        logAnchor("pre_submitted");
        logAnchor("initial_submitted");
        enterPhase(next);
      });
      return;
    }
    if (phase === "human-answer" && !trial.record.humanAnswer) {
      await runStudyAction(async () => {
        updateTrial(trial, await studyAction("human", { ...trialData(trial), humanAnswer: trial.humanAnswer }));
        logAnchor("human_answer_submitted");
        enterPhase(next);
      });
      return;
    }
    if (next === "recall") logAnchor("thinking_ended");
    enterPhase(next);
    return;
  }
  await runStudyAction(async () => {
    if (!trial.finished) {
      const anchors = new Set(eventsForTrial(trial).map(event => event.type));
      if (phase === "final-idea") {
        if (!anchors.has("post_submitted")) logAnchor("post_submitted");
        if (!anchors.has("final_idea_submitted")) logAnchor("final_idea_submitted");
        if (!anchors.has("thinking_ended")) logAnchor("thinking_ended");
      }
      if (!anchors.has("trial_completed")) logAnchor("trial_completed");
      const record = await studyAction("save", { ...trialData(trial), finalIdea: trial.finalIdea,
        recall: trial.recall, effort: phase === "final-idea"
          ? { post: trial.effort.post, satisfaction: trial.effort.satisfaction }
          : { noAi: trial.effort.noAi },
        events: eventsForTrial(trial) });
      updateTrial(trial, record);
    }
    const nextPosition = positionOfTrial() + 1;
    if (nextPosition === 49) {
      completeExperiment();
      return;
    }
    await openPosition(nextPosition);
    enterPhase(currentPath()[0]);
  });
}

function previousStep() {
  if (els.previous.disabled) return;
  const path = currentPath();
  enterPhase(path[path.indexOf(state.phase) - 1], "step_back");
}

async function repeatRound() {
  if (els.refreshMode.disabled) return;
  await runStudyAction(async () => {
    const trial = currentTrial();
    const updated = await studyAction("reserve", {
      ...trialData(trial), attempt: state.study.noAiAttempt, recall: trial.recall, effort: trial.effort,
      events: [...eventsForTrial(trial), createAnchor("round_replaced", beijingTimestamp())]
    });
    restoreStudyRecords(updated, readStudyCheckpoint());
    await openPosition(0);
    enterPhase(currentPath()[0]);
  });
}

async function sendAiMessage(recover = false) {
  const trial = currentTrial();
  if (state.phase !== "ai-response" || !trial.record.submissionId || trial.pending || trial.aiReply) return;
  const session = state;
  trial.pending = true;
  trial.aiError = "";
  stopTimer();
  const statusOnly = recover || trial.recovering || trial.record.aiStatus === "running";
  const request = trialData(trial);
  if (!statusOnly && trial.record.aiStatus === "failed") {
    request.retryOf = trial.record.aiAt;
    logAnchor("ai_retry_requested");
  } else if (!statusOnly && !eventsForTrial(trial).some(event => event.type === "ai_requested")) {
    logAnchor("ai_requested");
  }
  rememberStudy();
  updateTaskActions();
  try {
    let record = await studyAction(statusOnly ? "status" : "ai", request);
    while (record.aiStatus === "running" && state === session && currentTrial() === trial) {
      await new Promise(resolve => window.setTimeout(resolve, 1200));
      if (state !== session || currentTrial() !== trial) return;
      record = await studyAction("status", trialData(trial));
    }
    if (state !== session || currentTrial() !== trial) return;
    const previous = trial.record;
    updateTrial(trial, record);
    trial.recovering = false;
    if (record.aiStatus === "answered" && previous.aiStatus !== "answered") logAnchor("ai_answered");
    if (record.aiStatus === "failed" && record.aiAt !== previous.aiAt) logAnchor("ai_failed");
  } catch {
    if (state !== session || currentTrial() !== trial) return;
    trial.recovering = true;
    trial.aiError = "连接中断。请查询原请求状态，问题和分工已保留。";
  } finally {
    if (state === session && currentTrial() === trial) {
      trial.pending = false;
      els.responseText.textContent = trial.aiReply;
      updateTaskActions();
      if (trial.record.aiStatus === "answered") startTimer();
      rememberStudy();
      focusTask("ai-response");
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

async function enterStudy(data, checkpoint) {
  restoreStudyRecords(data, checkpoint);
  const completed = data.completed >= 49;
  if (completed) {
    state.roundIndex = 6;
    state.stageIndex = 6;
    state.phase = "final-idea";
  } else {
    await openPosition(data.completed);
  }

  els.headerParticipant.textContent = `${data.participantId} · 第 ${data.cycle} 周期 ${data.scheduleId}`;
  els.intro.classList.add("is-hidden");
  els.workspace.classList.remove("is-hidden");
  document.body.classList.add("is-experiment");
  setPointerHidden(true);
  els.fullscreen.classList.remove("is-hidden");
  els.exit.classList.remove("is-hidden");
  els.promptSettings.classList.add("is-hidden");
  els.taskContentButton.classList.add("is-hidden");
  $("#headerExport").disabled = !state.anchors.length;
  state.hasUnexportedRecords = Boolean(state.anchors.length);
  const copy = currentText().instructions;
  $("#initialBellHint").textContent = copy.initialBellHint;
  $("#finalBellHint").textContent = copy.finalBellHint;

  $("#initialTitle").textContent = copy.preInstruction;
  $("#assignmentHint").textContent = copy.assignmentHint;
  $("#finalTitle").textContent = copy.postInstruction;

  if (completed) {
    completeExperiment();
    return;
  }
  const phase = restoreTrialPage(checkpoint);
  if (!phase) {
    enterPhase(currentPath()[0]);
    return;
  }
  state.phase = phase;
  showPhase(phase);
  if (phase === "ai-response" && (currentTrial().record.aiStatus === "running" || currentTrial().recovering)) {
    void sendAiMessage(true);
  }
}

function askStudyReentry(data) {
  $("#reentryProgress").textContent = `实验编号 ${data.participantId}，入组序号 ${data.enrollment}。上次已归档 ${data.completed} / 49 项。继续上次进度将沿用本场文案 v${data.taskContent.version}，重新开始将使用最新发布版。`;
  els.reentryDialog.returnValue = "cancel";
  return new Promise(resolve => {
    els.reentryDialog.addEventListener("close", () => resolve(els.reentryDialog.returnValue), { once: true });
    els.reentryDialog.showModal();
  });
}

async function startOrResume(load, { fullScreen = false, askReentry = false } = {}) {
  if (els.start.disabled) return;
  els.start.disabled = els.participant.disabled = els.enrollment.disabled = els.promptSettings.disabled = els.taskContentButton.disabled = true;
  els.start.textContent = "正在读取场次…";
  els.participantError.textContent = "";
  const checkpoint = readStudyCheckpoint();
  try {
    let data = await load();
    if (askReentry && data.trials.length) {
      const choice = await askStudyReentry(data);
      if (choice === "restart") data = await studyRequest(`study/${data.id}/restart`, {});
      else if (choice === "continue") data = await studyRequest(`study/${data.id}`);
      else return;
    }
    if (data.archived) throw new Error("此场次已归档，请重新输入实验编号和入组序号。");
    await enterStudy(data, checkpoint?.id === data.id ? checkpoint : data.checkpoint);
  } catch (error) {
    state = emptySession();
    els.participantError.textContent = error.message;
  } finally {
    if (!state.study && fullScreen && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    els.start.disabled = els.participant.disabled = els.enrollment.disabled = els.promptSettings.disabled = els.taskContentButton.disabled = false;
    els.start.textContent = "进入实验";
  }
}

function startExperiment(event) {
  event.preventDefault();
  const participantId = els.participant.value.trim();
  const enrollment = els.enrollment.valueAsNumber;
  if (!participantId || !Number.isSafeInteger(enrollment) || enrollment < 1) {
    els.participantError.textContent = "请输入实验编号及正整数入组序号。";
    (participantId ? els.enrollment : els.participant).focus();
    return;
  }
  if (els.start.disabled) return;
  const requestedFullscreen = document.fullscreenEnabled && !document.fullscreenElement;
  if (requestedFullscreen) toggleFullscreen();
  void startOrResume(() => studyRequest("study", { participantId, enrollment }), { fullScreen: requestedFullscreen, askReentry: true });
}

function resumeAfterUnlock() {
  const checkpoint = readStudyCheckpoint();
  if (!state.study && checkpoint?.active && checkpoint.id) {
    void startOrResume(() => studyRequest(`study/${checkpoint.id}`));
  }
}

function resetToHome() {
  stopTimer();
  responseObserver?.disconnect();
  responseObserver = null;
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
  els.enrollment.value = "";
  studyError("");
  els.workspace.classList.add("is-hidden");
  els.completion.classList.add("is-hidden");
  els.intro.classList.remove("is-hidden");
  els.toast.classList.remove("show");
  $("#headerExport").disabled = true;
  els.participant.focus();
}

async function leaveStudy() {
  if (state.busy) return;
  await runStudyAction(async () => {
    await saveEvents(currentTrial(), captureStudyCheckpoint(false));
    rememberStudy(false);
    resetToHome();
  });
}

function exitExperiment() {
  if (state.busy) return;
  if (!state.hasUnexportedRecords) {
    void leaveStudy();
    return;
  }
  els.exitDialog.returnValue = "";
  els.exitDialog.showModal();
}

function exportData() {
  if (!state.anchors.length) return;
  const lines = [
    "设计认知实验记录", `被试编号：${state.participantId}`,
    `场次：${state.study.id} · 入组序号：${state.study.enrollment} · 第 ${state.study.runNumber ?? 1} 次 · 周期：${state.study.cycle} · 排程：${state.study.scheduleId}`,
    `模型：${state.study.model} · 提示词：原始 C／P／G`,
    `本场题目与引导语版本：v${state.study.taskContent.version}`,
    `导出时间：${beijingTimestamp()}`, "时间使用 ISO 8601 北京时间（UTC+8）",
    "回答来源：独立思考 = 口述回顾，H = 本人回答，A = AI 回答", "", "【分配表】"
  ];
  for (const round of state.rounds) {
    lines.push(round.number ? `第 ${round.number} 轮 · ${round.mode} ${round.material}（${round.questionSet}） ${round.sources.join("")}` : "No AI · 独立阶段");
    round.attempts.forEach(({ questionSet, trials }, attemptIndex) => {
      for (const trial of trials) {
        if (!trial.record) continue;
        const record = trial.record;
        const replaced = attemptIndex < round.attempts.length - 1;
        const status = replaced ? "换题前记录" : trial.finished ? "已完成" : "未完成";
        lines.push("", "========================================",
          round.number ? `第 ${round.number} 轮 · ${round.mode} ${round.material}（${round.questionSet}） · ${round.id}` : `No AI · ${questionSet.id} · 尝试 ${attemptIndex + 1}`,
          `${round.number ? `题号 ${(round.number - 1) * 7 + record.step} · ` : ""}${record.task.stageTitle ?? record.task.name} · ${round.number ? trial.source : "独立思考"}（${status}）`,
          `步号：${record.step} · 试次：${record.id}`, `题干：${record.task.prompt}`);
        if (record.originalStep) lines.push(`原场次实际作答步号：${record.originalStep}（按现行阶段编号导出）`);
        if (replaced) lines.push(trial.finished ? "换题前状态：已提交" : "换题前状态：未提交草稿");
        if (record.task.caseText) lines.push(`案例：\n${record.task.caseText}`);
        if (record.materials.length) lines.push("【本步锁定素材】", ...record.materials.map(item =>
          `第 ${item.step} 步 ${item.activity} · ${item.fieldName}：${item.text}`));
        lines.push("【时间锚点】");
        for (const event of eventsForTrial(trial)) {
          const label = displayLabel(event.type, trial);
          lines.push(`${event.timestamp}  ${label ? label + " · " : ""}${event.type} · ${event.phase} · ${event.id}`);
        }
        if (round.number) {
          lines.push("", `提交标识：${record.submissionId ?? ""}`, "【锁定问题】", trial.initial);
          lines.push("【Pre · 初步构思口述】", trial.preRecall, `Pre：${trial.effort.pre ?? "未记录"}`);
          if (trial.source === "H" && trial.humanAnswer) {
            lines.push("【本人回答】", trial.humanAnswerAt || "未提交草稿", trial.humanAnswer);
          }
          if (trial.source === "A") lines.push("【AI 回答】", trial.aiReplyAt, trial.aiReply, trial.aiError);
          lines.push("【最终想法】", trial.finalIdea);
        }
        lines.push(round.number ? "【Post · 继续构思口述】" : "【口述回顾】", trial.recall, "【心理努力评分】1-极低，5-中等，9-极高");
        if (round.number) {
          lines.push(`Post：${trial.effort.post ?? "未记录"}`);
          if (record.requiresSatisfaction) {
            lines.push("【反思 · 满意度】1-非常不满意，4-一般，7-非常满意",
              satisfactionQuestion(round.mode), `满意度：${trial.effort.satisfaction ?? "未记录"}`);
          }
          if (trial.effort.noAi != null) lines.push(`NO AI（旧版）：${trial.effort.noAi}`);
        } else {
          lines.push(`NO AI：${trial.effort.noAi ?? "未记录"}`);
        }
        lines.push(`归档时间：${record.completedAt ?? ""}`);
      }
    });
  }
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
  rememberStudy();
}

document.addEventListener("visibilitychange", observeResponseDisplay);
window.addEventListener("pageshow", observeResponseDisplay);
els.helpDialog.addEventListener("close", observeResponseDisplay);
els.exitDialog.addEventListener("close", observeResponseDisplay);
document.addEventListener("fieldwork:unlocked", resumeAfterUnlock);
if (!document.body.classList.contains("site-locked")) resumeAfterUnlock();
els.form.addEventListener("submit", startExperiment);
els.initialInput.maxLength = els.humanInput.maxLength = els.finalIdea.maxLength = els.taskReview.maxLength = responseLimit;
els.initialInput.addEventListener("input", () => {
  const trial = currentTrial();
  trial.initial = els.initialInput.value;
  state.hasUnexportedRecords = true;
  rememberStudy();
});
els.humanInput.addEventListener("input", () => {
  currentTrial().humanAnswer = els.humanInput.value;
  state.hasUnexportedRecords = true;
  rememberStudy();
});
els.finalIdea.addEventListener("input", () => {
  const trial = currentTrial();
  trial.finalIdea = els.finalIdea.value;
  state.hasUnexportedRecords = true;
  rememberStudy();
});
els.taskReview.addEventListener("input", () => {
  const trial = currentTrial();
  if (state.phase === "initial") trial.preRecall = els.taskReview.value;
  else trial.recall = els.taskReview.value;
  state.hasUnexportedRecords = true;
  rememberStudy();
});
els.effortScale.addEventListener("change", event => {
  const trial = currentTrial();
  if (!event.target.matches("input[type=radio]") || trial.finished || state.busy) return;
  trial.effort[event.target.name] = Number(event.target.value);
  state.hasUnexportedRecords = true;
  rememberStudy();
});
$("#headerExport").addEventListener("click", exportData);
$("#completionExport").addEventListener("click", exportData);
$("#returnHome").addEventListener("click", leaveStudy);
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
  if (els.exitDialog.returnValue === "exit") void leaveStudy();
});
document.addEventListener("fullscreenchange", () => {
  els.fullscreen.textContent = document.fullscreenElement ? "退出全屏" : "全屏";
});
els.bell.addEventListener("pointerdown", event => {
  if (event.pointerType === "mouse") event.preventDefault();
});
els.bell.addEventListener("click", () => {
  logAnchor("bell_pressed");
  void saveEvents().catch(() => { /* The same event IDs are saved with the task. */ });
});
els.previous.addEventListener("click", previousStep);
els.refreshMode.addEventListener("click", repeatRound);
els.next.addEventListener("click", advanceTask);
els.sendAi.addEventListener("click", () => sendAiMessage());
window.addEventListener("online", () => {
  if (state.study && currentTrial()?.recovering) void sendAiMessage(true);
});

function blocksTaskPointer(target) {
  return els.taskContent.classList.contains("pointer-hidden") &&
    els.taskContent.contains(target) && !target.closest(".voice-field, textarea, label[for], .input-action, .effort-scale");
}
document.addEventListener("click", event => {
  const mouseClick = event.detail > 0 && event.pointerType !== "touch";
  const hiddenPointerClick = mouseClick && blocksTaskPointer(event.target);
  const repeatedTaskClick = mouseClick && event.detail > 1 && event.target.closest(".task-actions button");
  if (!hiddenPointerClick && !repeatedTaskClick) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);
els.taskContent.addEventListener("pointerdown", event => {
  if (event.pointerType !== "touch" && blocksTaskPointer(event.target)) event.preventDefault();
}, true);
const enterFields = new Set([els.initialInput, els.humanInput, els.finalIdea, els.taskReview]);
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
  if (/^[1-9]$/.test(event.key) && !els.effortScale.classList.contains("is-hidden") &&
      !target.closest("textarea, select, [contenteditable], input:not([type=radio])")) {
    const group = els.effortScale.contains(target) ? target.closest("fieldset") : null;
    const scale = group ?? missingRating() ?? els.effortScale.querySelector("fieldset");
    const option = scale?.querySelector(`input[value="${event.key}"]:enabled`);
    if (!option) return;
    event.preventDefault();
    if (!event.repeat) {
      option.focus();
      option.click();
    }
    return;
  }
  if (event.key === "Enter") {
    if (els.effortScale.contains(target)) {
      event.preventDefault();
      if (event.repeat) return;
      const following = target.closest("fieldset")?.nextElementSibling;
      if (following && !following.disabled && !following.querySelector("input:checked")) {
        following.querySelector("input").focus();
      } else {
        els.next.click();
      }
    } else if (enterFields.has(target) && !target.readOnly) {
      event.preventDefault();
      if (!event.repeat) {
        if (target === els.taskReview && state.phase === "initial") els.initialInput.focus();
        else if (target === els.taskReview && state.phase === "final-idea") els.finalIdea.focus();
        else els.next.click();
      }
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

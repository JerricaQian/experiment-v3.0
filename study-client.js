"use strict";

const studyCheckpointKey = "fieldwork:study:" + location.pathname;
const formalStageOrder = [0, 1, 2, 3, 5, 4, 6];

function publishedStage(roundNumber, stepIndex) {
  const index = roundNumber ? formalStageOrder[stepIndex] : stepIndex;
  return currentText().stages[index];
}

function studyRequest(path, data) {
  const options = { signal: AbortSignal.timeout(14000) };
  if (data !== undefined) {
    options.method = "POST";
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(data);
  }
  return requestExperimentApi(path, options);
}

function positionOfTrial() {
  return state.roundIndex * stages.length + state.stageIndex;
}

function trialData(trial) {
  const { id, position, roundId, step, submissionId } = trial.record;
  return { trialId: id, position, roundId, step, submissionId };
}

function studyAction(action, data) {
  return studyRequest(`study/${state.study.id}/${action}`, data);
}

function updateTrial(trial, record) {
  trial.record = record;
  if (record.question !== null) trial.initial = record.question;
  if (record.humanAnswer != null) trial.humanAnswer = record.humanAnswer;
  trial.humanAnswerAt = record.humanAt ? beijingTimestamp(Date.parse(record.humanAt)) : "";
  trial.aiReply = record.aiReply ?? "";
  trial.aiReplyAt = record.aiAt ? beijingTimestamp(Date.parse(record.aiAt)) : "";
  trial.aiError = record.aiError ?? "";
  trial.finished = Boolean(record.completedAt);
  if (record.finalIdea !== null) trial.finalIdea = record.finalIdea;
  if (record.recall !== null) trial.recall = record.recall;
  if (record.preRecall != null) trial.preRecall = record.preRecall;
  if (record.effort) trial.effort = { ...trial.effort, ...record.effort };
}

function readStudyCheckpoint() {
  try {
    return JSON.parse(sessionStorage.getItem(studyCheckpointKey));
  } catch {
    return null;
  }
}

function captureStudyCheckpoint(active) {
  const trial = currentTrial();
  return {
    id: state.study.id, active, trialId: trial.record.id, phase: state.phase,
    ...(trial.source === "H" ? { humanAnswer: trial.humanAnswer } : {}),
    initial: trial.initial, preRecall: trial.preRecall, finalIdea: trial.finalIdea, recall: trial.recall, effort: trial.effort,
    seconds: trial.seconds, thinkingStarted: trial.thinkingStarted, aiStarted: trial.pending || trial.recovering,
    events: state.anchors.filter(event => event.trialId === trial.record.id)
  };
}

function rememberStudy(active = true) {
  if (!state.study || !currentTrial()?.record) return;
  try { sessionStorage.setItem(studyCheckpointKey, JSON.stringify(captureStudyCheckpoint(active))); } catch { /* The server retains submitted records. */ }
}

// A cached checkpoint can carry another tab's event ID for the same exposure.
function studyEventKey(event) {
  if (event.type === "answer_source_revealed" || event.type === "ai_reply_displayed") {
    return `${event.trialId}:${event.type}`;
  }
  return event.id;
}

function eventsForTrial(trial) {
  return state.anchors.filter(event => event.trialId === trial.record.id);
}

function saveEvents(trial = currentTrial(), checkpoint) {
  return studyAction("log", { ...trialData(trial), events: eventsForTrial(trial), checkpoint });
}

async function openPosition(position) {
  const record = await studyAction("open", { position });
  state.roundIndex = Math.floor(position / stages.length);
  state.stageIndex = position % stages.length;
  updateTrial(currentTrial(), record);
}

function restoreStudyRecords(data, checkpoint) {
  state.study = data;
  state.participantId = data.participantId;
  state.rounds = data.rounds.map(round => {
    const sets = round.number === 0
      ? [round.questionSet, ...reserveQuestionSets.slice(0, data.noAiAttempt).map(set => set.id)]
      : [round.questionSet];
    return { ...round, attempts: sets.map(id => createAttempt(round, questionSets.find(set => set.id === id))) };
  });
  for (const record of data.trials) {
    const round = state.rounds[Math.floor(record.position / stages.length)];
    updateTrial(round.attempts[record.attempt].trials[record.step - 1], record);
  }
  const events = new Map(data.events.map(event => [studyEventKey(event), event]));
  if (checkpoint?.id === data.id) {
    for (const event of checkpoint.events ?? []) {
      const key = studyEventKey(event);
      if (!events.has(key)) events.set(key, event);
    }
  }
  state.anchors = [...events.values()];
}

function restoreTrialPage(checkpoint) {
  const trial = currentTrial();
  const record = trial.record;
  let phase = checkpoint?.phase;
  if (phase === "recall" && currentRound().number) phase = "final-idea";
  if (phase === "human-thinking") phase = "human-reflection";
  if (trial.source === "H" && !record.humanAnswer && phase === "final-idea") phase = "human-answer";
  if (checkpoint?.trialId === record.id && currentPath().includes(phase)) {
    if (!record.submissionId) {
      trial.initial = checkpoint.initial;
      trial.preRecall = checkpoint.preRecall ?? "";
    }
    if (trial.source === "H" && !record.humanAnswer) trial.humanAnswer = checkpoint.humanAnswer ?? "";
    if (record.finalIdea === null) trial.finalIdea = checkpoint.finalIdea;
    if (record.recall === null) trial.recall = checkpoint.recall;
    if (!trial.finished && checkpoint.effort) {
      trial.effort = { ...checkpoint.effort, ...record.effort };
      if (currentRound().number) delete trial.effort.noAi;
    }
    trial.seconds = checkpoint.seconds;
    trial.thinkingStarted = checkpoint.thinkingStarted;
    trial.recovering = Boolean(checkpoint.aiStarted && record.aiStatus === "unused");
    return phase;
  }
  if (record.humanAnswer) return "final-idea";
  if (record.question) return trial.source === "A" ? "ai-response" : "human-reflection";
  return null;
}

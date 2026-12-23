"use strict";

const aiModes = ["C", "P", "G"];
const modes = [
  { id: "no-ai", label: "no AI模式", taskCount: stages.length },
  ...aiModes.map(id => ({ id, label: `${id}模式`, taskCount: stages.length * 2 }))
];

function shuffle(items, random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function createExperimentPlan(participantId) {
  // Keep the allocation stable when the same participant number is entered again.
  let seed = 2166136261;
  for (const character of participantId) {
    seed = Math.imul(seed ^ character.codePointAt(0), 16777619);
  }
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const aiOrder = shuffle(aiModes, random);
  const sets = shuffle(primaryQuestionSets, random);
  const firstSources = new Map(aiOrder.map(mode => {
    const firstRound = shuffle(stages.map((_, index) => index < 3 ? "A" : "H"), random);
    return [mode, random() < 0.5 ? firstRound : firstRound.map(oppositeSource)];
  }));

  return ["no-ai", ...aiOrder, ...aiOrder].map((mode, roundIndex) => {
    const modeRound = roundIndex > aiOrder.length ? 2 : 1;
    const firstRound = firstSources.get(mode);
    const sources = firstRound ? (modeRound === 1 ? firstRound : firstRound.map(oppositeSource)) : stages.map(() => "H");
    return {
      mode,
      modeRound,
      questionSet: sets.filter(set => set.mode === mode)[modeRound - 1],
      sources
    };
  });
}

function oppositeSource(source) {
  return source === "H" ? "A" : "H";
}

function questionAt(questionSet, stageIndex, content) {
  const stage = stages[stageIndex];
  const set = content.questions[questionSet.id];
  return {
    key: stage.key,
    name: content.stages[stageIndex],
    prompt: set.prompts[stageIndex],
    caseText: stage.key === "analogy" ? set.caseText : ""
  };
}

function fullQuestionText(question) {
  return [question.prompt, question.caseText].filter(Boolean).join("\n\n");
}

function trialPath(mode, source) {
  const start = ["stage", "resting", "question"];
  if (mode === "no-ai") return [...start, "recall"];
  const thinking = source === "H" ? "human-thinking" : "ai-response";
  return [...start, "initial", thinking, "final-idea", "recall"];
}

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
      questionSet: sets[roundIndex],
      sources
    };
  });
}

function oppositeSource(source) {
  return source === "H" ? "A" : "H";
}

function questionAt(questionSet, stageIndex) {
  const stage = stages[stageIndex];
  return {
    ...stage,
    prompt: questionSet.prompts[stageIndex],
    caseTitle: stage.key === "analogy" ? questionSet.caseTitle : "",
    caseText: stage.key === "analogy" ? questionSet.caseText : ""
  };
}

function trialPath(mode, source) {
  if (mode === "no-ai") return ["resting", "question", "thinking", "recall"];
  if (source === "H") return ["resting", "question", "initial", "human-response"];
  return ["resting", "question", "ai-response"];
}

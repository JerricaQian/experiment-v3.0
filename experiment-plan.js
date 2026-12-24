"use strict";

const aiModes = ["C", "P", "G"];
const modes = [
  { id: "no-ai", label: "no AI模式", taskCount: stages.length },
  ...aiModes.map(id => ({ id, label: `${id}模式`, taskCount: stages.length * 2 }))
];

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

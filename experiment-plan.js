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
  const response = source === "H" ? ["human-thinking", "human-reflection"] : ["ai-response"];
  return [...start, "initial", ...response, "final-idea"];
}

const introBoldPattern = /\*\*([\s\S]+?)\*\*/g;

function plainIntro(text) {
  return text.replace(introBoldPattern, "$1");
}

function renderIntro(target, text) {
  const content = document.createDocumentFragment();
  let offset = 0;
  for (const match of text.matchAll(introBoldPattern)) {
    content.append(text.slice(offset, match.index));
    const bold = document.createElement("strong");
    bold.textContent = match[1];
    content.append(bold);
    offset = match.index + match[0].length;
  }
  content.append(text.slice(offset));
  target.replaceChildren(content);
}

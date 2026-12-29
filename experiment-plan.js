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
  const response = source === "H" ? ["human-reflection", "human-answer"] : ["ai-response"];
  return [...start, "initial", ...response, "final-idea"];
}

const boldPattern = /\*\*([\s\S]+?)\*\*/g;

function toggleEmphasis(input, status) {
  if (input.readOnly || input.disabled) return;
  const { value, selectionStart: start, selectionEnd: end } = input;
  const selected = value.slice(start, end);
  input.focus();
  if (!selected.trim()) {
    status.textContent = "请先选中要加粗的文字。";
    return;
  }

  const marker = "**";
  const overlaps = [...value.matchAll(boldPattern)].filter(match =>
    match.index < end && match.index + match[0].length > start);
  const first = overlaps[0];
  const last = overlaps.at(-1);
  const left = first ? Math.min(first.index, start) : start;
  const right = last ? Math.max(last.index + last[0].length, end) : end;
  const allBold = overlaps.length === 1 && start >= first.index && end <= first.index + first[0].length;

  let replacement;
  let offset;
  let length;
  if (allBold) {
    // Keep the parts on either side bold when only a subrange was selected.
    const inner = first[1];
    const from = Math.max(0, start - left - marker.length);
    const to = Math.min(inner.length, end - left - marker.length);
    if (from >= to) {
      status.textContent = "请选择标记之间的文字。";
      return;
    }
    const before = from ? marker + inner.slice(0, from) + marker : "";
    const after = to < inner.length ? marker + inner.slice(to) + marker : "";
    replacement = before + inner.slice(from, to) + after;
    offset = before.length;
    length = to - from;
  } else {
    // Merge any previous emphasis touched by the selection into one range.
    const plain = value.slice(left, right).replace(boldPattern, "$1");
    replacement = marker + plain + marker;
    offset = marker.length;
    length = plain.length;
  }
  if (input.maxLength >= 0 && value.length - (right - left) + replacement.length > input.maxLength) {
    status.textContent = "文字已达长度上限，请缩短后再设置加粗。";
    return;
  }
  input.setRangeText(replacement, left, right, "end");
  input.setSelectionRange(left + offset, left + offset + length);
  status.textContent = "";
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function renderEmphasis(target, text) {
  const content = document.createDocumentFragment();
  let offset = 0;
  for (const match of text.matchAll(boldPattern)) {
    content.append(text.slice(offset, match.index));
    const bold = document.createElement("strong");
    bold.textContent = match[1];
    content.append(bold);
    offset = match.index + match[0].length;
  }
  content.append(text.slice(offset));
  target.replaceChildren(content);
}

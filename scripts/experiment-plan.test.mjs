import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const evaluate = expression => JSON.parse(runInNewContext([
  readFileSync(new URL("../questions.js", import.meta.url), "utf8"),
  readFileSync(new URL("../experiment-plan.js", import.meta.url), "utf8"),
  `const defaultContent = ${readFileSync(new URL("../task-content.json", import.meta.url), "utf8")};`,
  `JSON.stringify(${expression})`
].join("\n")));

test("the T01–T09 question bank preserves the stage names and inline analogy cases", () => {
  const sets = evaluate('questionSets.map(set => stages.map((_, index) => questionAt(set, index, defaultContent)))');
  assert.deepEqual(evaluate('reserveQuestionSets.map(set => set.id)'), ["T08", "T09"]);
  const caseNames = ["Keep", "Airbnb", "潮汐", "薄荷健康", "高德地图", "多邻国", "闲鱼", "Google Arts & Culture", "滴答清单"];
  assert.equal(sets.length, caseNames.length);
  sets.forEach((set, index) => {
    assert.equal(set.length, 7);
    assert.equal(set[4].name, "反思");
    assert.ok(set.every(({ prompt }) => /^(题目|问题)：/.test(prompt)));
    assert.ok(set[3].caseText.includes(caseNames[index]));
    assert.ok(set[3].caseText.includes("\n"));
    assert.ok(set[3].prompt.endsWith("创造一个新的想法。"));
    assert.ok(set.every(({ caseText }, stage) => Boolean(caseText) === (stage === 3)));
  });
});

test("only H has a separate reflection page before the combined final idea and recall page", () => {
  const paths = evaluate('[trialPath("no-ai", "H"), trialPath("P", "H"), trialPath("C", "A")]');
  assert.deepEqual(paths, [
    ["stage", "resting", "question", "recall"],
    ["stage", "resting", "question", "initial", "human-thinking", "human-reflection", "final-idea"],
    ["stage", "resting", "question", "initial", "ai-response", "final-idea"]
  ]);
});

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
    assert.deepEqual(set.map(item => item.name), ["请根据题目构想场景", "定义设计问题", "构想一个设计方案", "基于案例，补充新的想法", "反思想法可行性", "重构你的想法", "将其他内容合成进想法中"]);
    assert.ok(set[0].prompt.includes("、"));
    assert.ok(set.slice(1).every(({ prompt }) => prompt.startsWith("请")));
    assert.ok(set[3].caseText.includes(caseNames[index]));
    assert.ok(set[3].caseText.includes("\n"));
    assert.ok(set[3].prompt.endsWith("创造一个新的想法。"));
    assert.ok(set.every(({ caseText }, stage) => Boolean(caseText) === (stage === 3)));
  });
});

test("H writes an answer after reflection while A proceeds to the AI reply", () => {
  const paths = evaluate('[trialPath("no-ai", "H"), trialPath("P", "H"), trialPath("C", "A")]');
  assert.deepEqual(paths, [
    ["stage", "resting", "question", "recall"],
    ["stage", "resting", "question", "initial", "human-reflection", "human-answer", "final-idea"],
    ["stage", "resting", "question", "initial", "ai-response", "final-idea"]
  ]);
});

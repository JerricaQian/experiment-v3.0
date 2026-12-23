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

test("each participant gets seven distinct rounds and a complementary H/A pair for every AI mode and activity", () => {
  const plans = evaluate('Array.from({ length: 100 }, (_, n) => createExperimentPlan(String(n + 1)))');
  const firstPlan = evaluate('createExperimentPlan("1")');
  assert.deepEqual(plans[0], firstPlan);
  assert.ok(new Set(plans.map(plan => plan.map(round => round.mode).join(","))).size > 1);
  assert.ok(new Set(plans.map(plan => plan[1].sources.join(""))).size > 1);

  for (const plan of plans) {
    assert.equal(plan.length, 7);
    assert.deepEqual(plan[0].sources, Array(7).fill("H"));
    assert.equal(plan[0].mode, "no-ai");
    assert.equal(new Set(plan.map(round => round.questionSet.id)).size, 7);
    assert.equal(plan[0].questionSet.id, "T01");
    const bindings = { C: ["T02", "T03"], P: ["T04", "T05"], G: ["T06", "T07"] };
    for (const [mode, sets] of Object.entries(bindings)) {
      const rounds = plan.filter(round => round.mode === mode);
      assert.deepEqual(rounds.map(round => round.modeRound), [1, 2]);
      assert.deepEqual(rounds.map(round => round.questionSet.id).sort(), sets);
      const [first, second] = rounds.map(round => round.sources);
      assert.equal(first.length, 7);
      assert.equal(second.length, 7);
      assert.ok([3, 4].includes(first.filter(source => source === "A").length));
      for (let stage = 0; stage < 7; stage++) {
        assert.deepEqual([first[stage], second[stage]].sort(), ["A", "H"]);
      }
    }
  }
});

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

test("H and A have separate initial, thinking, final and recall pages after the question", () => {
  const paths = evaluate('[trialPath("no-ai", "H"), trialPath("P", "H"), trialPath("C", "A")]');
  assert.deepEqual(paths, [
    ["stage", "resting", "question", "recall"],
    ["stage", "resting", "question", "initial", "human-thinking", "final-idea", "recall"],
    ["stage", "resting", "question", "initial", "ai-response", "final-idea", "recall"]
  ]);
});

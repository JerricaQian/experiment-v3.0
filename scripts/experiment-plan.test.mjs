import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const evaluate = expression => JSON.parse(runInNewContext([
  readFileSync(new URL("../questions.js", import.meta.url), "utf8"),
  readFileSync(new URL("../experiment-plan.js", import.meta.url), "utf8"),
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
    for (const mode of ["C", "P", "G"]) {
      const rounds = plan.filter(round => round.mode === mode);
      assert.deepEqual(rounds.map(round => round.modeRound), [1, 2]);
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

test("each main and reserve set presents its matched reference only during analogy", () => {
  const sets = evaluate('questionSets.map(set => stages.map((_, index) => questionAt(set, index)))');
  const expected = [
    "社区球场预约板", "城市漫步卡", "图书馆安静区", "社区工具柜", "市集导览板",
    "共享休息空间的座位翻牌", "自助书架", "公园路线牌", "学校共享冰箱"
  ];
  assert.deepEqual(sets.map(set => set[3].caseTitle), expected);
  assert.equal(new Set(sets.map(set => set[3].caseText)).size, expected.length);
  for (const set of sets) {
    assert.equal(set.length, 7);
    assert.ok(set.every(({ prompt }) => prompt.trim()));
    assert.deepEqual(set.filter(({ caseText }) => caseText).map(({ key }) => key), ["analogy"]);
  }
});

test("only C/P/G H trials have an initial thought page before the human answer", () => {
  const paths = evaluate('[trialPath("no-ai", "H"), trialPath("P", "H"), trialPath("C", "A")]');
  assert.deepEqual(paths, [
    ["resting", "question", "thinking", "recall"],
    ["resting", "question", "initial", "human-response"],
    ["resting", "question", "ai-response"]
  ]);
});

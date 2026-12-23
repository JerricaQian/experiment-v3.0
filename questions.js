"use strict";

const stages = [
  { key: "scene", name: "情境构建", shortName: "情境" },
  { key: "define", name: "问题定义", shortName: "定义" },
  { key: "ideate", name: "方案构想", shortName: "构想" },
  { key: "analogy", name: "类比推理", shortName: "类比" },
  { key: "reflect", name: "反思", shortName: "反思" },
  { key: "reframe", name: "方案重构", shortName: "重构" },
  { key: "synthesize", name: "合成", shortName: "合成" }
];

const questionSets = [
  { id: "T01", mode: "no-ai" },
  { id: "T02", mode: "C" },
  { id: "T03", mode: "C" },
  { id: "T04", mode: "P" },
  { id: "T05", mode: "P" },
  { id: "T06", mode: "G" },
  { id: "T07", mode: "G" },
  { id: "T08", mode: null },
  { id: "T09", mode: null }
];

const primaryQuestionSets = questionSets.filter(set => set.mode !== null);
const reserveQuestionSets = questionSets.filter(set => set.mode === null);

"use strict";

const stages = [
  { key: "scene", name: "情境构建" },
  { key: "define", name: "问题定义" },
  { key: "ideate", name: "方案构想" },
  { key: "analogy", name: "类比推理" },
  { key: "reflect", name: "思考" },
  { key: "reframe", name: "方案重构" },
  { key: "synthesize", name: "合成" }
];

const keepCase = `Keep 是一款健身指导应用，可以记录训练过程，提供适合不同人群和目标的训练计划，并帮助用户查看身体变化。

① 按人群、器械和阶段目标组合训练计划。
② 提供语音指导，自动记录训练进度。
③ 记录跑步路线，提供跑前热身与跑后拉伸。
④ 查看跑步轨迹，按课程表逐步完成跑步目标。
⑤ 拍照记录训练成果，与好友分享并互相鼓励。`;

// Each scenario follows the same seven activities and uses the same analogy case.
const questionSets = [
  { id: "Q01", name: "社区运动", scene: "傍晚的社区运动场、树荫、跑道、等候的居民", goal: "利用零碎时间开展日常运动", reframe: "运动后恢复", element: "进度可视化" },
  { id: "Q02", name: "街区探索", scene: "午后的旧街区、纸地图、巷口、手写招牌", goal: "在陌生街区规划短途探索", reframe: "旅途中安排短暂休息", element: "同伴推荐" },
  { id: "Q03", name: "下班休息", scene: "雨夜的窗边、台灯、雨声、沙发", goal: "下班后从工作状态过渡到休息", reframe: "利用午后短暂休息恢复精力", element: "阶段目标" },
  { id: "Q04", name: "共享厨房", scene: "周末的社区厨房、案板、食材、等待使用的邻居", goal: "安排多人共用厨房时的饮食准备", reframe: "分配和利用剩余食材", element: "共享清单" },
  { id: "Q05", name: "车站换乘", scene: "雨天的火车站、站台、行李、临时广播", goal: "在乘车途中处理行程变动", reframe: "出发前准备行李", element: "个性化提醒" },
  { id: "Q06", name: "公共阅读", scene: "午后的图书馆、书架、共享桌、翻书声", goal: "在公共阅读空间找到适合自己的座位", reframe: "找到适合当前时间的阅读材料", element: "按时长选择" },
  { id: "Q07", name: "食材采购", scene: "清晨的露天集市、水果筐、秤、吆喝声", goal: "在有限预算下选择一周的食材", reframe: "缩短一周的备餐时间", element: "计划卡" },
  { id: "B01", name: "户外步行", scene: "清晨的河边步道、石阶、晨雾、脚步声", goal: "选择适合自己的户外步行路线", reframe: "雨天保持适量室内活动", element: "同行邀请" },
  { id: "B02", name: "自备午餐", scene: "午间的办公室茶水间、饭盒、热气、共享冰箱", goal: "在上班日携带和保存自备午餐", reframe: "减少一次性餐盒使用", element: "循环借还记录" }
].map(({ id, name, scene, goal, reframe, element }) => ({
  id, name,
  prompts: [
    `请根据以下关键词构想一个使用场景：${scene}。请说明场景里发生了什么。`,
    `请界定一类可能出现在该场景中的用户，并指出他们在「${goal}」时遇到的一项具体困难。`,
    "请围绕刚才确定的用户和困难，构想一个可以解决问题的设计方案。",
    "请参照 Keep 案例中的一个做法，在刚才的构思基础上提出一个不同的想法。说明借鉴了什么。",
    "请思考刚才提出的想法是否可行，指出一个实施时可能遇到的困难及其原因。",
    `请沿用同一类用户，从「${reframe}」的方向重新构思一个方案。`,
    `请在重构后的方案中加入「${element}」元素，并说明它在方案中的作用。`
  ]
}));

const primaryQuestionSets = questionSets.slice(0, 7);
const reserveQuestionSets = questionSets.slice(7);

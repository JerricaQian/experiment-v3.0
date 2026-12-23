"use strict";

const stages = [
  { key: "scene", name: "情境构建", shortName: "情境" },
  { key: "define", name: "问题定义", shortName: "定义" },
  { key: "ideate", name: "方案构想", shortName: "构想" },
  { key: "analogy", name: "类比推理", shortName: "类比" },
  { key: "reflect", name: "思考", shortName: "思考" },
  { key: "reframe", name: "方案重构", shortName: "重构" },
  { key: "synthesize", name: "合成", shortName: "合成" }
];

// Restore the matched references from the earlier Fieldwork question bank.
const questionSets = [
  {
    id: "Q01", name: "社区运动", scene: "傍晚的社区运动场、树荫、跑道、等候的居民", goal: "利用零碎时间开展日常运动", reframe: "运动后恢复", element: "进度可视化",
    caseTitle: "社区球场预约板",
    caseText: "社区球场预约板把全天时段画成一格一格。居民按可用时段选格，球场关闭或下雨时则把预约卡移到候补栏，其他居民也能看出哪些时间可重新安排。"
  },
  {
    id: "Q02", name: "街区探索", scene: "午后的旧街区、纸地图、巷口、手写招牌", goal: "在陌生街区规划短途探索", reframe: "旅途中安排短暂休息", element: "同伴推荐",
    caseTitle: "城市漫步卡",
    caseText: "城市漫步卡把路线拆成可组合的小段。每段注明步行时间、一个观察点和最近的公共设施，使用者可以选任意两段拼成一条短路线。"
  },
  {
    id: "Q03", name: "下班休息", scene: "雨夜的窗边、台灯、雨声、沙发", goal: "下班后从工作状态过渡到休息", reframe: "利用午后短暂休息恢复精力", element: "阶段目标",
    caseTitle: "图书馆安静区",
    caseText: "图书馆的安静区把共享桌、独立座位和休息区逐层分开，并在边界处用灯光和材质变化提示应降低音量。"
  },
  {
    id: "Q04", name: "共享厨房", scene: "周末的社区厨房、案板、食材、等待使用的邻居", goal: "安排多人共用厨房时的饮食准备", reframe: "分配和利用剩余食材", element: "共享清单",
    caseTitle: "社区工具柜",
    caseText: "社区工具柜为每件工具设置借还卡。借用者填上归还时间，管理员根据卡片安排整理与检查，让后来的使用者有据可查。"
  },
  {
    id: "Q05", name: "车站换乘", scene: "雨天的火车站、站台、行李、临时广播", goal: "在乘车途中处理行程变动", reframe: "出发前准备行李", element: "个性化提醒",
    caseTitle: "市集导览板",
    caseText: "市集导览板把摊位分为正在营业、即将开始和临时休息三类。到访者可以查看下一次开放的时间，或选择附近仍可到访的摊位。"
  },
  {
    id: "Q06", name: "公共阅读", scene: "午后的图书馆、书架、共享桌、翻书声", goal: "在公共阅读空间找到适合自己的座位", reframe: "找到适合当前时间的阅读材料", element: "按时长选择",
    caseTitle: "共享休息空间的座位翻牌",
    caseText: "共享休息空间用翻牌提示座位是否可用。使用者离开时把牌子翻回空闲，下一位可以直接判断哪几个座位适合停留。"
  },
  {
    id: "Q07", name: "食材采购", scene: "清晨的露天集市、水果筐、秤、吆喝声", goal: "在有限预算下选择一周的食材", reframe: "缩短一周的备餐时间", element: "计划卡",
    caseTitle: "自助书架",
    caseText: "自助书架为书籍贴上主题和阅读时长标签，读者可以先按可用时间筛选，再按主题找到合适的书，也可以把书放回其他类别供人发现。"
  },
  {
    id: "B01", name: "户外步行", scene: "清晨的河边步道、石阶、晨雾、脚步声", goal: "选择适合自己的户外步行路线", reframe: "雨天保持适量室内活动", element: "同行邀请",
    caseTitle: "公园路线牌",
    caseText: "公园入口的路线牌用颜色区分距离，用图标标出坡道、休息点和出口。步行者可以在出发前根据时间和体力选路线，也可以在中途换成更短的路线。"
  },
  {
    id: "B02", name: "自备午餐", scene: "午间的办公室茶水间、饭盒、热气、共享冰箱", goal: "在上班日携带和保存自备午餐", reframe: "减少一次性餐盒使用", element: "循环借还记录",
    caseTitle: "学校共享冰箱",
    caseText: "学校共享冰箱将当天使用、可共享和待清理的物品分区，并为每个格子配上日期签，使使用者能快速判断应先处理哪个物品。"
  }
].map(({ id, name, scene, goal, reframe, element, caseTitle, caseText }) => ({
  id, name, caseTitle, caseText,
  prompts: [
    `请根据以下关键词构想一个使用场景：${scene}。请说明场景里发生了什么。`,
    `请界定一类可能出现在该场景中的用户，并指出他们在「${goal}」时遇到的一项具体困难。`,
    "请围绕刚才确定的用户和困难，构想一个可以解决问题的设计方案。",
    "请参照这套题的参考案例中的一个做法，在刚才的构思基础上提出一个不同的想法。说明借鉴了什么。",
    "请思考刚才提出的想法是否可行，指出一个实施时可能遇到的困难及其原因。",
    `请沿用同一类用户，从「${reframe}」的方向重新构思一个方案。`,
    `请在重构后的方案中加入「${element}」元素，并说明它在方案中的作用。`
  ]
}));

const primaryQuestionSets = questionSets.slice(0, 7);
const reserveQuestionSets = questionSets.slice(7);

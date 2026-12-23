"use strict";

const keepCase = `
  <p>Keep 是一款健身指导应用软件，可以记录训练进程，并根据不同人的情况制定具有针对性的健身减肥计划。用户可以及时查看自身的身体变化。</p>
  <p><strong>主要功能</strong></p>
  <ul>
    <li>多种健身训练供你选择：训练计划针对不同人群、器械和阶段目标组合编排，适用广泛健身场景。</li>
    <li>真人同步训练记录训练进度：全程语音督导，自动同步进度，不需要背动作、记组数。</li>
    <li>精准跑步记录：记录跑步路线，提供跑前热身与跑后拉伸等专业指导。</li>
    <li>用步伐丈量世界：记录跑步轨迹，制定有氧课程表，帮助用户达成跑步目标。</li>
    <li>分享健身成果：拍照记录每天的变化，分享好友相互勉励，让健身不再是孤独的坚持。</li>
  </ul>`;

const cases = {
  IC: `案例：Keep是一款健身指导应用软件，可以对训练进程进行记录，并根据不同人的情况制定具有针对性的健身减肥计划，通过该软件，你可以及时查看自身的身体变化。
主要功能：
① 多种健身训练供你选择：训练计划针对不同人群、各种器械和阶段健身目标组合编排，适用最广泛的健身场景。
② 真人同步训练记录训练进度：全程语音督导，自动同步进度，不需要背动作、记组数，跟着 Keep 马上练起来。
③ 精准跑步记录，让你的跑步更加系统：精准跑步路线记录，跑前热身与跑后拉伸，Keep 提供更加完善和专业的跑步指导。
④ 用步伐丈量世界：在 Keep 记录你的跑步轨迹，制定有氧课程表，助你更快达成你的跑步目标。
⑤ 分享健身成果，一起进步：拍照记录每一天的变化，分享好友相互勉励，在 Keep 健身不再是孤独的坚持。`,
  HC: `案例： Airbnb最初作为一种住宿共享服务开始，让用户可以租借私人住宿。随后，Airbnb推出了“体验”功能，这一功能扩展了其服务范围，从单纯的住宿共享转变为提供独特的本地体验和活动。
本地化体验：Airbnb的体验功能允许当地人创建并提供独特的活动和体验，让游客能够以一种全新的方式探索目的地。
多样性：从城市徒步游、烹饪课程到冒险活动，体验的种类多样，满足不同游客的兴趣和需求。
用户友好的界面：通过简洁直观的设计，用户可以轻松浏览和预订体验。
社交互动：这一功能鼓励游客与当地人和其他旅行者进行互动，增强了旅行的社交元素。
质量保证：Airbnb对体验提供者进行筛选，确保提供的体验质量和安全性。
可持续性和支持当地经济：通过支持当地小型企业和个人，这一服务模式有助于促进目的地的可持续发展。`,
  AC: `案例：潮汐是一款支持睡眠、冥想、专注与放松的身心健康应用，通过自然声音、引导练习和睡眠记录等功能，为用户提供从睡前放松、夜间记录到清晨唤醒的支持。
主要功能：
① 自然声音与助眠内容：提供海浪、雨声、森林等自然声音，以及睡眠故事和助眠冥想，用户可以选择或混合声音，营造适合自己的休息氛围。
② 冥想与呼吸引导：针对睡前、午休、减压等不同情境，提供冥想课程与呼吸练习，引导用户放松身心。
③ 睡眠监测与报告：记录夜间睡眠情况、梦话与鼾声，并以睡眠报告呈现睡眠阶段、时长和评分，帮助用户了解自己的睡眠状态。
④ 自然唤醒与小憩计时：提供自然声音唤醒、午休与小憩计时，让用户根据休息安排设置计时和唤醒方式。
⑤ 专注计时与过程回顾：提供番茄钟、倒计时等专注模式，搭配背景声音，并通过专注与冥想报告呈现练习次数和累计时长`,
  SC: `薄荷健康是一款支持饮食记录、营养查询与体重管理的健康应用，通过食物数据库、个性化饮食方案和身体数据记录，帮助用户了解日常饮食与身体变化，管理自己的健康目标。
主要功能：
① 食物热量与营养查询：提供多种食物的热量及营养素信息，帮助用户了解食物构成，为日常饮食选择提供参考。
② 饮食与运动记录：支持记录每日三餐、热量摄入和运动消耗，并对记录进行分析，帮助用户回顾日常饮食与活动情况。
③ 个性化饮食方案：根据用户的身体情况与体重管理目标，提供饮食计划和食谱，辅助用户安排日常饮食。
④ 身体变化追踪：记录体重、体脂和围度等数据，呈现一段时间内的变化，帮助用户回顾体重管理过程。
⑤ 社区交流与打卡：支持用户分享饮食记录和管理经验，参与打卡与挑战活动，与有相似目标的伙伴相互鼓励。`
};
const stages = [
  { key: "scene", name: "情境构建", description: "请根据题目构想一个场景，可以包含其中可能出现的事物、体验与感受。请先阅读完整题目，确认后再按铃开始思考。", prompt: (profile) => profile.scene },
  { key: "define", name: "问题定义", description: "根据场景，定义一类用户群体和他们的痛点需求。请先静息，确认阅读完整题目后按铃开始思考。", prompt: (profile) => `请思考____（用户）在${profile.domain}方面有____需求或痛点` },
  { key: "ideate", name: "方案构想", description: "围绕刚才确定的用户需求或痛点，构想一个可以解决问题的想法。先按铃开始思考，结束时再次按铃示意。", prompt: () => "请围绕你刚刚确定的用户需求 / 痛点，构想一个可以解决这个问题的想法" },
  { key: "analogy", name: "类比推理", description: "参照所给设计案例，基于刚刚的想法创造一个新的想法。先阅读案例与题目，确认后按铃开始。", prompt: () => "请参照以上案例，基于你刚刚的想法，创造一个新的想法", caseFor: (profile) => profile.condition === "IC" ? keepCase : "" },
  { key: "reflect", name: "反思", description: "请先静息。发布任务后按铃开始思考，结束后按铃示意，并对刚刚的思考过程进行说明。", prompt: () => "请思考你刚刚构想的想法的可行性" },
  { key: "reframe", name: "方案构想 · 重构", description: "请先静息。发布任务后先按铃再开始思考。思考结束后请按铃示意，并对刚刚的思考过程进行说明。", prompt: (profile) => `请抛弃之前的想法，依旧以____为用户，从${profile.reframeDomain}的方向重新构思一个想法`, note: "请口述刚刚的想法生成过程。" },
  { key: "synthesize", name: "合成", description: "下面会展示一个设计元素。请在 90 秒内，基于刚刚的想法加入这个新元素。先按铃开始思考，结束后按铃示意并说明过程。", prompt: (profile) => `请在你刚刚的想法中加入${profile.element}元素`, note: "请口述刚刚的想法生成过程。" }
];

const modeProfiles = [
  { condition: "IC", scene: "森林、动物、空气、声音、风景等", domain: "运动健身", reframeDomain: "疾病监控", element: "打卡", ai: false },
  { condition: "HC", scene: "工作室：布置你喜欢的桌椅和装饰物", domain: "旅行探险", reframeDomain: "睡眠健康", element: "好友圈", ai: true },
  { condition: "AC", scene: "城市公共空间：为通勤者创造一段可恢复精力的体验", domain: "日常通勤", reframeDomain: "健康习惯", element: "提醒", ai: true },
  { condition: "SC", scene: "社区夜行：让居民安心地在夜间步行和停留", domain: "社区生活", reframeDomain: "安全感知", element: "共创", ai: true }
];

const exactPrompts = {
  IC: ["题目：请根据以下关键词构想一个场景：森林、动物、空气、声音、风景等", "题目：构想一个设计方案：请思考_____（用户）在运动健身方面有______需求或痛点", "题目：请围绕你刚刚确定的用户需求/痛点 构想一个可以解决这个问题的想法", "问题：请参照以上案例，基于你刚刚的想法，创造一个新的想法。", "问题：请思考你刚刚构思的想法的可行性", "问题：请抛弃之前的想法依旧以___为用户从疾病监控的方向重新构思一个想法", "问题：请在你刚刚的想法中加入打卡元素"],
  HC: ["问题：请根据以下关键词构想一个场景：工作室、桌椅、装饰物等", "题目：请思考_____（用户）在旅行探险方面有______需求或痛点", "题目：请围绕你刚刚确定的用户需求/痛点 构想一个可以解决这个问题的想法", "问题：请参照以上案例，基于你刚刚的想法，创造一个新的想法。", "问题：请思考你刚刚构思的想法的可行性", "问题：请抛弃之前的想法依旧以___为用户从睡眠健康的方向重新构思一个想法", "问题：请在你刚刚的想法中加入好友圈元素"],
  AC: ["题目：请根据以下关键词构想一个场景：海边、夜晚、月光、海浪、微风等", "题目：构想一个设计方案：请思考________（用户）在睡眠与休息方面有________需求或痛点", "题目：请围绕你刚刚确定的用户需求/痛点 构想一个可以解决这个问题的想法", "问题：请参照以上案例，基于你刚刚的想法，创造一个新的想法。", "问题：请思考你刚刚构思的想法的可行性", "问题：请抛弃之前的想法依旧以___为用户从日间精力管理的方向重新构思一个设计方案。", "问题：请在你刚刚的想法中加入游戏闯关元素"],
  SC: ["题目：请根据以下关键词构想一个场景：田野、清晨、作物、泥土、阳光等。", "题目：构想一个设计方案：请思考_____（用户）在日常饮食与营养管理方面有______需求或痛点", "题目：请围绕你刚刚确定的用户需求/痛点 构想一个可以解决这个问题的想法", "问题：请参照以上案例，基于你刚刚的想法，创造一个新的想法。", "问题：请思考你刚刚构思的想法的可行性", "问题：请抛弃之前的想法依旧以___为用户从减少食物浪费的方向重新构思一个设计方案。", "问题：请在你刚刚的想法中加入积分奖励元素"]
};
const tasks = modeProfiles.flatMap((profile, modeIndex) => stages.map((stage, stageIndex) => ({
  condition: profile.condition,
  modeIndex,
  stageIndex,
  taskIndex: modeIndex * stages.length + stageIndex,
  name: stageIndex === 5 ? "方案重构" : stage.name,
  description: "",
  prompt: exactPrompts[profile.condition][stageIndex],
  note: "请口述刚刚的想法生成的过程",
  caseHtml: stageIndex === 3 ? cases[profile.condition] : "",
  ai: profile.ai
})));
const questionSets = Object.fromEntries(modeProfiles.map(({ condition }) => [
  condition, backupQuestions[condition].map(buildBackupPrompts)
]));

const state = {
  participantId: "",
  promptSession: null,
  taskIndex: 0,
  phase: "ready",
  seconds: 90,
  timerId: null,
  anchors: [],
  chats: [],
  reviews: [],
  modeAttempts: modeProfiles.map(() => 1),
  aiPendingTaskIds: new Set(),
  aiDrafts: new Map(),
  scInitialSubmissions: new Map(),
  aiErrors: new Map(),
  priorTasks: new Map(),
  aiUsedTaskIds: new Set(),
  completedTaskIndexes: new Set(),
  modeTaskIndexes: modeProfiles.map((_, index) => index * stages.length)
};
const $ = (selector) => document.querySelector(selector);
const els = {
  intro: $("#introSection"), workspace: $("#workspace"), form: $("#participantForm"), participant: $("#participantId"), participantError: $("#participantError"), headerParticipant: $("#headerParticipant"),
  start: $("#startExperimentButton"), promptSettings: $("#promptSettingsButton"),
  condition: $("#conditionLabel"), workspaceTitle: $("#workspaceTitle"), taskIndex: $("#taskIndex"), taskTitle: $("#taskTitle"), taskDetails: $("#taskDetails"), taskPrompt: $("#taskPrompt"), caseStudy: $("#caseStudy"), caseContent: $("#caseContent"), taskStatus: $("#taskStatus"), taskNote: $("#taskNote"),
  timer: $("#timer"), taskTimer: $("#taskTimer"), progress: $("#progressIndicator"), stepper: $("#stepper"), workLayout: $("#workLayout"), bell: $("#bellButton"), next: $("#nextButton"),
  previous: $("#previousButton"), refreshMode: $("#refreshMode"), taskPanel: $("#taskPanel"), taskContent: $("#taskContent"), taskStimulus: $("#taskStimulus"), taskReview: $("#taskReview"),
  fullscreen: $("#fullscreenButton"), completion: $("#completion"),
  aiCard: $("#aiCard"), chatHistory: $("#chatHistory"), ideaInput: $("#ideaInput"), sendAi: $("#sendAi"), aiFootnote: $("#aiFootnote"),
  toast: $("#toast"), helpDialog: $("#helpDialog"), restScreen: $("#restScreen")
};

function taskForAttempt(taskIndex, attempt = state.modeAttempts[tasks[taskIndex].modeIndex]) {
  const base = tasks[taskIndex];
  const sets = questionSets[base.condition];
  const setIndex = (attempt - 1) % (sets.length + 1);
  const question = setIndex === 0 ? base : sets[setIndex - 1][base.stageIndex];
  return { ...base, ...question, attempt, setIndex };
}
function currentTask() { return taskForAttempt(state.taskIndex); }
function taskKey(task = currentTask()) { return `${task.taskIndex}:${task.attempt}`; }
function previousTaskIndex(task = currentTask()) {
  const prior = state.priorTasks.get(taskKey(task));
  if (prior && taskKey(taskForAttempt(prior.taskIndex)) === taskKey(prior)) return prior.taskIndex;
  return task.stageIndex > 0 ? task.taskIndex - 1 : null;
}
function formatTime(seconds) { return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`; }
function beijingTimestamp(value = Date.now()) {
  const utcPlusEight = 8 * 60 * 60 * 1000;
  return new Date(new Date(value).getTime() + utcPlusEight).toISOString().replace(/Z$/, "+08:00");
}
function toast(message) { els.toast.textContent = message; els.toast.classList.add("show"); window.clearTimeout(toast.timeout); toast.timeout = window.setTimeout(() => els.toast.classList.remove("show"), 2600); }

function renderSteps() {
  const currentMode = currentTask().modeIndex;
  els.stepper.innerHTML = modeProfiles.map((profile, index) => {
    const modeStart = index * stages.length;
    const modeCompleted = tasks.slice(modeStart, modeStart + stages.length).every((_, taskIndex) => state.completedTaskIndexes.has(modeStart + taskIndex));
    const stateClass = index === currentMode ? "active" : modeCompleted ? "done" : "";
    return `<button class="mode-tab ${stateClass}" type="button" role="tab" aria-selected="${index === currentMode}" aria-controls="taskPanel" data-mode-index="${index}"><span>${String(index + 1).padStart(2, "0")}</span><span>${profile.condition}</span></button>`;
  }).join("");
  els.progress.style.width = `${((currentMode + 1) / modeProfiles.length) * 100}%`;
}
function escapeHtml(value) { const node = document.createElement("div"); node.textContent = value; return node.innerHTML; }
function formatChatContent(value) {
  return String(value).replace(/\r\n?/g, "\n").split(/\n\s*\n/).map(paragraph => {
    const safe = escapeHtml(paragraph).replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
    return `<p>${safe.replace(/\n/g, "<br>")}</p>`;
  }).join("");
}
function renderChat() {
  updateExportState();
  const messages = state.chats.filter((item) => item.taskKey === taskKey());
  els.chatHistory.innerHTML = messages.map((message) => `<div class="chat-message ${message.role}">${formatChatContent(message.content)}</div>`).join("");
  els.chatHistory.scrollTop = els.chatHistory.scrollHeight;
}
function canUseAi() {
  return currentTask().ai && state.phase === "thinking" &&
    !state.aiUsedTaskIds.has(taskKey()) && !state.aiPendingTaskIds.has(taskKey());
}
function usesCollaborationSteps(task = currentTask()) {
  return task.condition === "HC" || task.condition === "AC";
}
function showsCollaboration(task) {
  return task.ai && ["collaboration", "thinking"].includes(state.phase);
}
function renderAiState() {
  const task = currentTask();
  const visible = showsCollaboration(task);
  els.aiCard.classList.toggle("is-hidden", !visible);
  if (!visible) {
    els.ideaInput.disabled = true;
    els.sendAi.disabled = true;
    return;
  }
  const usesSteps = usesCollaborationSteps(task);
  els.aiCard.classList.toggle("hc-mode", usesSteps);
  if (usesSteps) { renderHc(); return; }
  const preparing = state.phase === "collaboration";
  if (preparing) els.chatHistory.replaceChildren();
  else renderChat();
  const key = taskKey();
  const initial = state.scInitialSubmissions.get(key);
  const used = state.aiUsedTaskIds.has(key);
  const pending = state.aiPendingTaskIds.has(key);
  const enabled = canUseAi();
  const canPrepare = preparing && !initial && !used && !pending;
  els.ideaInput.disabled = !(canPrepare || enabled);
  els.sendAi.disabled = !(canPrepare || (enabled && aiApiUrl));
  els.ideaInput.value = (preparing ? initial?.content : undefined) ?? state.aiDrafts.get(key) ?? "";
  els.sendAi.textContent = preparing ? (initial || used ? "已提交，点击 → 继续" : "提交初步想法") :
    pending ? "发送中…" : "发送";
  els.aiFootnote.textContent = preparing ? "" : state.aiErrors.get(key) || (aiApiUrl ? "" : "AI 服务尚未配置。");
}
function renderTask({ resetTimer = true, resetScroll = true } = {}) {
  const task = currentTask();
  els.taskReview.value = state.reviews.find(item => item.taskKey === taskKey(task))?.content || "";
  state.modeTaskIndexes[task.modeIndex] = state.taskIndex;
  window.clearInterval(state.timerId);
  if (resetTimer) state.seconds = 90;
  els.condition.textContent = `MODE / ${task.condition} · STAGE ${String(task.stageIndex + 1).padStart(2, "0")}`;
  els.workspaceTitle.textContent = task.condition;
  els.taskIndex.textContent = `${task.condition} · ${String(task.stageIndex + 1).padStart(2, "0")} / ${String(stages.length).padStart(2, "0")}`;
  els.taskTitle.textContent = task.name;
  els.taskPrompt.textContent = task.prompt.replace(/^(题目|问题)[：:]\s*/, "");
  els.caseContent.textContent = task.caseHtml;
  els.caseStudy.classList.toggle("is-hidden", !task.caseHtml);
  els.timer.value = els.timer.textContent = formatTime(state.seconds);
  const isBriefing = state.phase === "briefing";
  const isResting = state.phase === "resting";
  const isQuestionPage = state.phase === "ready" && task.ai;
  const isThinking = state.phase === "thinking";
  const isComplete = state.phase === "complete";
  const isCollaborationPage = showsCollaboration(task);
  if (isResting || isThinking) els.toast.classList.remove("show");
  els.taskPanel.classList.toggle("is-resting", isResting);
  els.taskPanel.classList.toggle("is-recalling", isComplete);
  els.taskStimulus.classList.toggle("is-hidden", isCollaborationPage);
  els.taskTimer.classList.toggle("is-concealed", isQuestionPage || isCollaborationPage);
  els.taskPanel.setAttribute("aria-labelledby", isCollaborationPage ? "aiTitle" : isComplete ? "taskNote" : "taskTitle");
  els.taskStatus.textContent = { briefing: "阅读中", resting: "静息中", ready: "准备中", collaboration: "协作准备中",
    thinking: "思考中", complete: "已完成" }[state.phase];
  els.taskStatus.className = "status-badge";
  els.taskDetails.classList.toggle("is-hidden", isBriefing || isResting);
  els.restScreen.classList.toggle("is-hidden", !isResting);
  const nextAction = { briefing: "开始静息", resting: "结束静息并显示题目",
    ready: task.ai ? "进入 AI 协作" : "开始思考", collaboration: "开始思考",
    thinking: "进入回顾", complete: "完成并进入下一项" }[state.phase];
  els.next.title = nextAction;
  els.next.setAttribute("aria-label", `下一步，${nextAction}`);
  els.previous.disabled = isBriefing && previousTaskIndex(task) === null;
  els.taskNote.textContent = task.note;
  if (resetScroll) {
    els.taskStimulus.scrollTop = 0;
    els.aiCard.scrollTop = 0;
  }
  renderSteps();
  renderAiState();
  if (isThinking && state.seconds > 0) startThinkingTimer();
}
function startRest() {
  state.phase = "resting";
  logAnchor("rest_started");
  renderTask();
  els.next.focus({ preventScroll: true });
}
function endRest() {
  if (state.phase !== "resting") return;
  logAnchor("rest_ended");
  state.phase = "ready";
  renderTask();
  els.next.focus({ preventScroll: true });
}
function logAnchor(type, extra = {}) {
  const task = currentTask();
  state.anchors.push({ participantId: state.participantId, taskIndex: task.taskIndex, taskKey: taskKey(task), attempt: task.attempt, mode: task.condition, modeIndex: task.modeIndex + 1, stage: task.name, stageIndex: task.stageIndex + 1, type, timestamp: beijingTimestamp(), ...extra });
  updateExportState();
}
function startThinking() {
  state.phase = "thinking";
  logAnchor("thinking_started");
  renderTask({ resetScroll: false });
  if (usesCollaborationSteps() && hcSession().initialQueued) submitHc();
  const scInitial = state.scInitialSubmissions.get(taskKey());
  if (scInitial?.queued) {
    scInitial.queued = false;
    sendAiMessage();
  }
}
function startThinkingTimer() {
  const usesSteps = usesCollaborationSteps();
  const session = usesSteps ? hcSession() : null;
  state.timerId = window.setInterval(() => {
    if (session?.pending) return;
    state.seconds = Math.max(0, state.seconds - 1);
    els.timer.value = els.timer.textContent = formatTime(state.seconds);
    if (session && (session.step === 1 || session.step === 3)) {
      session.stepSeconds = Math.max(0, session.stepSeconds - 1);
    }
    if (state.seconds === 0) {
      window.clearInterval(state.timerId);
      logAnchor("time_up");
    }
  }, 1000);
}
async function sendAiMessage() {
  const task = currentTask();
  if (task.condition !== "SC") return;
  const key = taskKey(task);
  const content = els.ideaInput.value.trim();
  const initial = state.scInitialSubmissions.get(key);
  const metadata = { participantId: state.participantId, taskIndex: task.taskIndex, taskKey: key, mode: task.condition, stage: task.name, timestamp: beijingTimestamp() };
  if (state.phase === "collaboration" && !initial && !state.aiUsedTaskIds.has(key) && !state.aiPendingTaskIds.has(key)) {
    state.scInitialSubmissions.set(key, { content, queued: true });
    if (content) state.chats.push({ ...metadata, role: "user", kind: "initial_thought", content });
    logAnchor("sc_initial_submitted", { fromPhase: state.phase });
    renderAiState();
    els.next.focus({ preventScroll: true });
    return;
  }
  if (!canUseAi() || !content || !aiApiUrl) return;
  const chats = state.chats;
  const pending = state.aiPendingTaskIds;
  state.aiErrors.delete(key);
  pending.add(key);
  renderAiState();
  try {
    const payload = await requestExperimentApi("ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        condition: task.condition,
        stage: task.name,
        stageIndex: task.stageIndex + 1,
        taskPrompt: task.caseHtml ? `${task.prompt}\n${task.caseHtml}` : task.prompt,
        participantInput: content,
        sessionId: state.promptSession.sessionId
      })
    });
    if (!payload.text) throw new Error("AI 未返回文字，请重试。");
    if (state.chats !== chats) return;
    if (initial?.content !== content) chats.push({ ...metadata, role: "user", content });
    chats.push({ ...metadata, timestamp: beijingTimestamp(), role: "assistant", content: payload.text });
    state.aiUsedTaskIds.add(key);
    state.aiDrafts.delete(key);
    updateExportState();
  } catch (error) {
    if (state.chats === chats) state.aiErrors.set(key, error.message || "AI 请求失败，请稍后重试。");
  } finally {
    pending.delete(key);
    if (state.chats === chats && taskKey() === key) {
      renderAiState();
    }
  }
}
function setPointerHidden(hidden) {
  els.taskContent.classList.toggle("pointer-hidden", hidden);
}
function toggleFullscreen() {
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  } else if (document.fullscreenEnabled) {
    document.documentElement.requestFullscreen().catch(() => toast("浏览器未进入全屏，可使用浏览器的全屏功能。"));
  } else {
    toast("当前浏览器需手动进入全屏。");
  }
}
async function startExperiment(event) {
  event.preventDefault();
  const id = els.participant.value.trim();
  if (!id) { els.participantError.textContent = "请输入实验编号后继续。"; els.participant.focus(); return; }
  if (els.start.disabled) return;
  els.start.disabled = els.participant.disabled = els.promptSettings.disabled = true;
  els.start.textContent = "正在锁定版本…";
  els.participantError.textContent = "";
  const requestedFullscreen = document.fullscreenEnabled && !document.fullscreenElement;
  if (requestedFullscreen) toggleFullscreen();
  try {
    const session = await requestExperimentApi("prompt-session", {
      method: "POST", signal: AbortSignal.timeout(12000)
    });
    if (typeof session.sessionId !== "string" || !Number.isSafeInteger(session.version) || session.version < 1) {
      throw new Error("服务未返回有效版本。");
    }
    state.promptSession = session;
  } catch (error) {
    els.participantError.textContent = `无法锁定本场提示词版本。 ${error.message}`;
    if (requestedFullscreen && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    return;
  } finally {
    els.start.disabled = els.participant.disabled = els.promptSettings.disabled = false;
    els.start.textContent = "进入实验";
  }
  state.participantId = id;
  els.headerParticipant.textContent = id;
  els.intro.classList.add("is-hidden");
  els.workspace.classList.remove("is-hidden");
  document.body.classList.add("is-experiment");
  setPointerHidden(true);
  els.fullscreen.classList.remove("is-hidden");
  els.promptSettings.classList.add("is-hidden");
  state.phase = "briefing";
  renderTask();
  els.next.focus({ preventScroll: true });
}
function resetToHome() {
  window.clearInterval(state.timerId);
  Object.assign(state, {
    participantId: "",
    promptSession: null,
    taskIndex: 0,
    phase: "ready",
    seconds: 90,
    timerId: null,
    anchors: [],
    chats: [],
    reviews: [],
    modeAttempts: modeProfiles.map(() => 1),
    aiPendingTaskIds: new Set(),
    aiDrafts: new Map(),
    scInitialSubmissions: new Map(),
    aiErrors: new Map(),
    priorTasks: new Map(),
    aiUsedTaskIds: new Set(),
    completedTaskIndexes: new Set(),
    modeTaskIndexes: modeProfiles.map((_, index) => index * stages.length)
  });
  hcSessions.clear();
  document.body.classList.remove("is-experiment");
  setPointerHidden(false);
  els.fullscreen.classList.add("is-hidden");
  els.promptSettings.classList.remove("is-hidden");
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  els.aiCard.classList.add("is-hidden");
  els.headerParticipant.textContent = "未开始";
  els.participant.value = "";
  els.restScreen.classList.add("is-hidden");
  els.workspace.classList.add("is-hidden");
  els.completion.classList.add("is-hidden");
  els.intro.classList.remove("is-hidden");
  els.participant.focus();
  updateExportState();
}
function updateExportState() {
  $("#headerExport").disabled = !state.anchors.length && !state.chats.length && !state.reviews.length;
}
function exportData() {
  if (!state.anchors.length && !state.chats.length && !state.reviews.length) return;
  const lines = ["设计认知实验记录", `被试编号：${state.participantId}`,
    `本场提示词版本（HC / AC / SC）：v${state.promptSession.version}`,
    `导出时间：${beijingTimestamp()}`, "时间使用 ISO 8601 北京时间（UTC+8）", ""];
  const attemptedTasks = modeProfiles.flatMap((_, modeIndex) =>
    Array.from({ length: state.modeAttempts[modeIndex] }, (_, i) =>
      stages.map((_, step) => taskForAttempt(modeIndex * stages.length + step, i + 1))
    ).flat()
  );
  attemptedTasks.forEach(task => {
    const key = taskKey(task);
    const anchors = state.anchors.filter(item => item.taskKey === key);
    const chats = state.chats.filter(item => item.taskKey === key);
    const review = state.reviews.find(item => item.taskKey === key);
    if (!anchors.length && !chats.length && !review) return;
    const setLabel = task.setIndex === 0 ? "原题" : `备用题 ${task.setIndex}`;
    lines.push("========================================", `${task.condition} · 第 ${task.attempt} 轮（${setLabel}） · ${task.stageIndex + 1} · ${task.name}`, `题干：${task.prompt.replace(/^(题目|问题)[：:]\s*/, "")}`, "", "【时间锚点】");
    anchors.forEach(item => lines.push(`${beijingTimestamp(item.timestamp)}  ${item.type}${item.fromPhase ? ` · ${item.fromPhase}` : ""}`));
    lines.push("", "【协作与独立思考记录】");
    chats.forEach(item => lines.push(`[${beijingTimestamp(item.timestamp)}] ${item.role === "assistant" ? "AI" : "被试"}${item.kind ? ` · ${item.kind}` : ""}`, item.content, ""));
    lines.push("【任务回顾记录】");
    if (review) lines.push(`首次记录：${beijingTimestamp(review.createdAt)}`, `最后更新：${beijingTimestamp(review.updatedAt)}`, review.content);
    else lines.push("尚无回顾记录");
    lines.push("");
  });
  const blob = new Blob(["\uFEFF", lines.join("\n")], { type: "text/plain;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `fieldwork-${state.participantId || "session"}.txt`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 0);
  toast("已导出时间锚点、对话及回顾记录 TXT");
}
function completeExperiment() {
  const anchorCount = state.anchors.length;
  const chatCount = state.chats.filter((message) => message.role === "assistant").length;
  els.workspace.classList.add("is-hidden");
  els.completion.classList.remove("is-hidden");
  $("#completionSummary").textContent = `已记录 ${anchorCount} 个时间锚点与 ${chatCount} 次 AI 协作。请导出数据交给实验员。`;
  setPointerHidden(false);
}
function advanceTask() {
  if (state.phase === "briefing") { startRest(); return; }
  if (state.phase === "resting") { endRest(); return; }
  if (state.phase === "ready" && currentTask().ai) {
    state.phase = "collaboration";
    renderTask();
    return;
  }
  if (state.phase === "ready" || state.phase === "collaboration") { startThinking(); return; }
  if (state.phase === "thinking") {
    if (usesCollaborationSteps()) saveHcJudgment();
    logAnchor("thinking_ended");
    state.phase = "complete";
    state.completedTaskIndexes.add(state.taskIndex);
    renderTask({ resetTimer: false });
    els.next.focus({ preventScroll: true });
    return;
  }
  if (state.phase !== "complete") return;
  if (state.completedTaskIndexes.size === tasks.length) { completeExperiment(); return; }
  const task = currentTask();
  const nextStageIndex = task.stageIndex + 1;
  state.taskIndex = nextStageIndex < stages.length
    ? task.modeIndex * stages.length + nextStageIndex
    : tasks.findIndex((_, taskIndex) => !state.completedTaskIndexes.has(taskIndex));
  state.priorTasks.set(taskKey(), task);
  state.phase = "briefing";
  renderTask();
  els.next.focus({ preventScroll: true });
}

function previousStep() {
  if (els.previous.disabled) return;
  const task = currentTask();
  const fromPhase = state.phase;
  if (state.phase === "briefing") {
    logAnchor("step_back", { fromPhase });
    state.taskIndex = previousTaskIndex(task);
    state.phase = state.completedTaskIndexes.has(state.taskIndex) ? "complete" : "briefing";
    renderTask();
  } else {
    const previousPhase = { resting: "briefing", ready: "resting", collaboration: "ready",
      thinking: task.ai ? "collaboration" : "ready", complete: "thinking" };
    state.phase = previousPhase[state.phase];
    if (fromPhase === "complete") state.completedTaskIndexes.delete(state.taskIndex);
    logAnchor("step_back", { fromPhase });
    renderTask({ resetTimer: fromPhase !== "complete" });
  }
  els.next.focus({ preventScroll: true });
}
function refreshModeTasks() {
  const task = currentTask();
  logAnchor("mode_refreshed", { fromPhase: state.phase });
  const first = task.modeIndex * stages.length;
  for (let offset = 0; offset < stages.length; offset++) {
    state.completedTaskIndexes.delete(first + offset);
  }
  state.modeAttempts[task.modeIndex]++;
  state.taskIndex = first;
  startRest();
}
function switchMode(modeIndex) {
  const currentMode = currentTask().modeIndex;
  if (modeIndex === currentMode) return;
  if (state.phase === "thinking") {
    window.clearInterval(state.timerId);
    logAnchor("mode_switched");
  }
  state.modeTaskIndexes[currentMode] = state.taskIndex;
  const modeStart = modeIndex * stages.length;
  const firstIncomplete = tasks.slice(modeStart, modeStart + stages.length)
    .findIndex((_, taskIndex) => !state.completedTaskIndexes.has(modeStart + taskIndex));
  state.taskIndex = firstIncomplete === -1 ? state.modeTaskIndexes[modeIndex] : modeStart + firstIncomplete;
  state.phase = "briefing";
  renderTask();
}

els.form.addEventListener("submit", startExperiment);
els.taskReview.addEventListener("input", event => {
  const task = currentTask();
  const now = beijingTimestamp();
  let review = state.reviews.find(item => item.taskKey === taskKey(task));
  if (!review && !event.target.value.trim()) return;
  if (!review) {
    review = { taskIndex: state.taskIndex, taskKey: taskKey(task), mode: task.condition, stage: task.name, stageIndex: task.stageIndex + 1, createdAt: now };
    state.reviews.push(review);
  }
  review.content = event.target.value;
  review.updatedAt = now;
  updateExportState();
});
$("#headerExport").addEventListener("click", exportData);
$("#completionExport").addEventListener("click", exportData);
$("#returnHome").addEventListener("click", resetToHome);
$("#returnLastTask").addEventListener("click", () => {
  els.completion.classList.add("is-hidden");
  els.workspace.classList.remove("is-hidden");
  setPointerHidden(true);
  renderTask({ resetTimer: false });
  els.next.focus({ preventScroll: true });
});
els.fullscreen.addEventListener("click", toggleFullscreen);
document.addEventListener("fullscreenchange", () => {
  els.fullscreen.textContent = document.fullscreenElement ? "退出全屏" : "全屏";
});
els.bell.addEventListener("pointerdown", event => {
  if (event.pointerType === "mouse") event.preventDefault();
});
els.bell.addEventListener("click", () => logAnchor("bell_pressed", { fromPhase: state.phase }));
els.previous.addEventListener("click", previousStep);
els.refreshMode.addEventListener("click", refreshModeTasks);
els.next.addEventListener("click", advanceTask);
els.stepper.addEventListener("click", (event) => {
  const tab = event.target.closest("[data-mode-index]");
  if (tab) switchMode(Number(tab.dataset.modeIndex));
});
els.sendAi.addEventListener("click", sendAiMessage);
els.ideaInput.addEventListener("input", () => state.aiDrafts.set(taskKey(), els.ideaInput.value));
els.ideaInput.addEventListener("keydown", (event) => { if ((event.metaKey || event.ctrlKey) && event.key === "Enter") sendAiMessage(); });
function blocksTaskPointer(target) {
  return els.taskContent.classList.contains("pointer-hidden") &&
    els.taskContent.contains(target) &&
    !target.closest(".voice-field, textarea, label[for], .input-action");
}
document.addEventListener("click", (event) => {
  const mouseClick = event.detail > 0 && event.pointerType !== "touch";
  const hiddenPointerClick = mouseClick && blocksTaskPointer(event.target);
  const repeatedTaskClick = mouseClick && event.detail > 1 && event.target.closest(".task-actions button:not(#bellButton)");
  if (!hiddenPointerClick && !repeatedTaskClick) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);
els.taskContent.addEventListener("pointerdown", (event) => {
  if (event.pointerType !== "touch" && blocksTaskPointer(event.target)) event.preventDefault();
}, true);
document.addEventListener("keydown", (event) => {
  if (event.repeat && event.key === "Enter" && event.target.closest(".task-actions")) event.preventDefault();
  if (!event.repeat && event.key === "F2" && state.participantId && !els.workspace.classList.contains("is-hidden")) {
    event.preventDefault();
    setPointerHidden(!els.taskContent.classList.contains("pointer-hidden"));
  }
  if (event.key === "Escape") setPointerHidden(false);
});
$("#helpButton").addEventListener("click", () => els.helpDialog.showModal());
$("#closeHelp").addEventListener("click", () => els.helpDialog.close());

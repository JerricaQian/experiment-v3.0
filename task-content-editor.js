"use strict";

(() => {
  const open = $("#taskContentButton");
  const dialog = $("#taskContentDialog");
  const close = $("#closeTaskContent");
  const editor = $("#taskContentEditor");
  const status = $("#taskContentStatus");
  const tabs = $("#contentTabs");
  const sets = $("#contentSet");
  const stageSelect = $("#contentStage");
  const prompt = $("#contentPrompt");
  const caseText = $("#contentCase");
  const caseField = $("#contentCaseField");
  const stageNames = $("#contentStageNames");
  const instructionNames = {
    preInstruction: "初步构思页引导语",
    assignmentHint: "问题解答分工提示",
    humanTitle: "H 试次继续思考提示",
    aiTitle: "AI 回复页标题",
    aiInstruction: "A 试次继续思考提示",
    postInstruction: "继续构思页引导语",
    recallTitle: "No AI 口述回顾提示",
    cpgRecallTitle: "CPG 初步构思与继续构思口述提示",
    sendAi: "生成 AI 回复按钮",
    retryAi: "重试 AI 回复按钮",
    waitingAi: "等待 AI 回复时的提示",
    initialRequired: "提问留空时的提示",
    finalRequired: "最终想法留空时的提示",
    questionBellHint: "题目页敲铃提醒",
    initialBellHint: "初步构思页提问敲铃提醒",
    aiBellHint: "AI 回复页开始与结束思考敲铃提醒",
    humanBellHint: "H 回答页敲铃提醒",
    finalBellHint: "最终想法敲铃提醒",
    recallBellHint: "口述页敲铃提醒",
    noAiIntro: "No AI 阶段介绍",
    cpgIntro: "CPG 阶段介绍",
    modeC: "C 模式介绍与题目页提示",
    modeP: "P 模式介绍与题目页提示",
    modeG: "G 模式介绍与题目页提示"
  };

  let release;
  let content;
  let controller;
  let editingDraft = false;
  for (const { id, mode } of questionSets) {
    sets.add(new Option(`${id} · ${mode ? modeLabel(mode) : "备选题"}`, id));
  }

  function selectPage(page) {
    $("#contentQuestions").classList.toggle("is-hidden", page !== "questions");
    $("#contentCopy").classList.toggle("is-hidden", page !== "copy");
    for (const button of tabs.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.contentPage === page));
    }
  }

  function showQuestion() {
    const set = content.questions[sets.value];
    prompt.value = set.prompts[stageSelect.selectedIndex];
    caseText.value = set.caseText;
    caseField.classList.toggle("is-hidden", stageSelect.value !== "analogy");
  }

  function fillFields() {
    const selectedStage = stageSelect.value;
    stageSelect.replaceChildren(...stages.map(({ key }, index) => new Option(content.stages[index], key)));
    if (selectedStage) stageSelect.value = selectedStage;
    for (const [index, field] of [...stageNames.querySelectorAll("input")].entries()) {
      field.value = content.stages[index];
    }
    for (const field of $("#contentInstructions").querySelectorAll("textarea")) {
      field.value = content.instructions[field.name];
    }
    $("#taskContentVersion").textContent = `已发布 v${release.version}${editingDraft ? " · 正在编辑本机草稿" : ""}`;
    showQuestion();
  }

  function field(labelText, input) {
    const label = document.createElement("label");
    label.append(labelText, input);
    return label;
  }

  for (const index of stages.keys()) {
    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = 48;
    input.addEventListener("input", () => {
      content.stages[index] = input.value;
      stageSelect.options[index].text = input.value;
    });
    const formalStep = formalStageOrder.indexOf(index) + 1;
    const label = formalStep === index + 1 ? `第 ${formalStep} 步` : `No AI 第 ${index + 1} 步 · CPG 第 ${formalStep} 步`;
    stageNames.append(field(label, input));
  }
  for (const [key, label] of Object.entries(instructionNames)) {
    const input = document.createElement("textarea");
    input.name = key;
    input.rows = 2;
    input.maxLength = 400;
    input.addEventListener("input", () => { content.instructions[key] = input.value; });
    $("#contentInstructions").append(field(label, input));
  }

  function draftKey(version) {
    return `fieldwork:task-content-draft:${location.pathname}:v${version}`;
  }

  function readDraft() {
    editingDraft = false;
    try {
      const stored = JSON.parse(localStorage.getItem(draftKey(release.version)));
      if (stored?.questions && stored.instructions && Array.isArray(stored.stages)) {
        editingDraft = true;
        return { ...stored, instructions: { ...release.content.instructions, ...stored.instructions } };
      }
    } catch { /* Local storage may be disabled. */ }
    return structuredClone(release.content);
  }

  open.addEventListener("click", async () => {
    if (state.participantId || dialog.open) return;
    controller?.abort();
    const session = controller = new AbortController();
    editor.classList.add("is-hidden");
    editor.disabled = close.disabled = false;
    status.textContent = "正在加载已发布的文案…";
    dialog.showModal();
    try {
      const published = await requestExperimentApi("task-content", { signal: session.signal });
      if (session.signal.aborted) return;
      release = published;
      content = readDraft();
      selectPage("questions");
      fillFields();
      editor.classList.remove("is-hidden");
      status.textContent = "";
      sets.focus();
    } catch (error) {
      if (!session.signal.aborted) status.textContent = error.message;
    }
  });

  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", event => { if (editor.disabled) event.preventDefault(); });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    controller?.abort();
    editor.classList.add("is-hidden");
    editor.disabled = close.disabled = false;
    status.textContent = "";
    release = content = controller = null;
  });
  tabs.addEventListener("click", event => {
    const button = event.target.closest("[data-content-page]");
    if (button) selectPage(button.dataset.contentPage);
  });
  sets.addEventListener("change", showQuestion);
  stageSelect.addEventListener("change", showQuestion);
  prompt.addEventListener("input", () => { content.questions[sets.value].prompts[stageSelect.selectedIndex] = prompt.value; });
  caseText.addEventListener("input", () => { content.questions[sets.value].caseText = caseText.value; });

  $("#contentSaveDraft").addEventListener("click", () => {
    try {
      localStorage.setItem(draftKey(release.version), JSON.stringify(content));
      status.textContent = "草稿已保存到当前浏览器。";
    } catch {
      status.textContent = "浏览器暂时无法保存草稿。";
    }
  });

  $("#contentPublish").addEventListener("click", async () => {
    if (editor.disabled || !release) return;
    const session = controller;
    editor.disabled = close.disabled = true;
    status.textContent = "正在发布…";
    try {
      const published = await requestExperimentApi("task-content/publish", {
        signal: session.signal, method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseVersion: release.version, content })
      });
      if (session.signal.aborted) return;
      try { localStorage.removeItem(draftKey(release.version)); } catch { /* Publishing does not depend on storage. */ }
      release = published;
      editingDraft = false;
      content = structuredClone(release.content);
      fillFields();
      status.textContent = `已发布 v${release.version}，新实验将使用此版本。`;
    } catch (error) {
      if (!session.signal.aborted) status.textContent = error.message;
    } finally {
      if (controller === session) editor.disabled = close.disabled = false;
    }
  });
})();

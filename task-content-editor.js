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
  const locationSelect = $("#contentLocation");
  const instructions = $("#contentInstructions");
  const modesInEditor = ["C", "P", "G"];
  const pages = {
    intros: [
      ["No AI · 阶段介绍", "独立阶段开始时，第一项任务之前。", { noAiIntro: "介绍正文" }],
      ["CPG · 总介绍", "No AI 完成后、首轮模式介绍之前。", { cpgIntro: "介绍正文" }],
      ...modesInEditor.map(mode => [`${mode} 模式 · 轮次介绍`, `每轮 ${mode} 模式开始时单独显示，位于第一项任务的阶段标题之前。`,
        { [`mode${mode}`]: "介绍正文" }])
    ],
    hints: [
      ...modesInEditor.map(mode => [`${mode} 模式 · 题目页`, `${mode} 模式每道题的题干和敲铃提醒下方，H 和 A 试次都显示。`,
        { [`questionHint${mode}`]: "题目页提示" }]),
      ["所有模式 · 题目页", "每道题的题干和案例下方，模式提示上方。", { questionBellHint: "敲铃提醒" }]
    ],
    writing: [
      ["No AI · 口述页", "题目页之后，口述框上方。", { recallTitle: "口述框标题" }],
      ["CPG · 初步构思页", "题目页之后，口述框下方的提问区。", {
        preInstruction: "提问框上方", initialBellHint: "提问框下方 · 敲铃提醒",
        assignmentHint: "提问框下方 · 回答分工", initialRequired: "未填问题时的弹出提示" }],
      ["CPG · H 继续思考页", "提交问题和 Pre 评分后显示，下一页填写本人回答。", {
        humanResponseTitle: "已提交问题上方 · 页面标题", humanReflectionTitle: "已提交问题下方 · 思考提示",
        aiBellHint: "思考提示下方 · 与 AI 回答页共用的敲铃提醒" }],
      ["CPG · H 填写回答页", "「本人回答」之后、最终想法页之前。", {
        humanInputTitle: "本人回答输入框上方", humanRequired: "未填写回答时的提示" }],
      ["CPG · A AI 回答页", "提交问题后，AI 回答的试次。", {
        aiTitle: "问题和回复上方的标题", sendAi: "生成回答按钮", waitingAi: "生成中 · 按钮文字",
        retryAi: "重试按钮", aiInstruction: "收到回复后 · 回复下方的思考提示", aiBellHint: "思考提示下方 · 与 H 继续思考页共用的敲铃提醒" }],
      ["CPG · 最终想法页", "继续思考后，口述框下方的最终想法区。", {
        postInstruction: "最终想法框上方", finalBellHint: "最终想法框下方 · 敲铃提醒", finalRequired: "未填最终想法时的弹出提示" }],
      ["CPG · 反思任务满意度", "仅在反思任务的 A 试次显示，位于 Post 量表下方。按当前轮次的模式显示对应题目。", {
        satisfactionC: "C 模式 · 七点满意度题目", satisfactionP: "P 模式 · 七点满意度题目",
        satisfactionG: "G 模式 · 七点满意度题目" }],
      ["CPG · 两页共用的口述框", "初步构思页和最终想法页的第一个输入框上方。", { cpgRecallTitle: "口述框标题" }],
      ["所有模式 · 口述框下方", "No AI 口述页、CPG 初步构思页和最终想法页共用。", { recallBellHint: "口述框下方 · 敲铃提醒" }]
    ]
  };

  let release;
  let content;
  let controller;
  let comparing = false;
  let dirty = false;
  let localDraft;
  let activePage;
  for (const { id } of questionSets) {
    const usage = id === "T01" ? "No AI 首套 / CPG 按排程" :
      id === "T07" ? "当前排程未使用" : ["T08", "T09"].includes(id) ? "No AI 备选" : "CPG 按排程";
    sets.add(new Option(`${id} · ${usage}`, id));
  }

  function selectPage(page) {
    activePage = page;
    $("#contentQuestions").classList.toggle("is-hidden", page !== "questions");
    $("#contentStagePage").classList.toggle("is-hidden", page !== "stages");
    $("#contentCopy").classList.toggle("is-hidden", !pages[page]);
    for (const button of tabs.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.contentPage === page));
    }
    if (pages[page]) {
      locationSelect.replaceChildren(...pages[page].map(([label], index) => new Option(label, index, false, index === 0)));
      showInstructions();
    } else if (page === "questions") {
      showQuestion();
    }
  }

  function showInstructions() {
    const [, placement, fields] = pages[activePage][locationSelect.selectedIndex];
    $("#contentPlacement").textContent = placement;
    instructions.replaceChildren();
    for (const [key, label] of Object.entries(fields)) {
      const input = document.createElement("textarea");
      input.name = key;
      input.rows = activePage === "intros" ? 6 : 2;
      input.maxLength = 400;
      input.value = (comparing ? release.content : content).instructions[key];
      input.addEventListener("input", () => { content.instructions[key] = input.value; });
      instructions.append(field(label, input));
      if (activePage === "intros" || activePage === "hints") {
        const preview = document.createElement("div");
        preview.className = "intro-preview";
        preview.setAttribute("aria-label", label + "预览");
        if (activePage === "hints") preview.classList.add("task-hint");
        if (!comparing) {
          const bar = document.createElement("div");
          bar.className = "copy-format";
          const bold = document.createElement("button");
          bold.type = "button";
          bold.className = "button button-secondary";
          bold.textContent = "加粗／取消加粗";
          bold.addEventListener("click", () => toggleEmphasis(input, status));
          const hint = document.createElement("span");
          hint.className = "field-hint";
          hint.textContent = activePage === "hints"
            ? "选中上方文字后点击加粗，或用 **文字** 标记。下方为预览。"
            : "用 **文字** 加粗。也可在「提示词设置」编辑同一篇介绍。";
          bar.append(bold, hint);
          instructions.append(bar);
        }
        input.addEventListener("input", () => renderEmphasis(preview, input.value));
        renderEmphasis(preview, input.value);
        instructions.append(preview);
      }
    }
    setReadOnly();
  }

  function stageLabel(index) {
    const step = formalStageOrder.indexOf(index) + 1;
    return step === index + 1 ? `第 ${step} 步` : `No AI 第 ${index + 1} 步 · CPG 第 ${step} 步`;
  }

  function showQuestion() {
    const set = (comparing ? release.content : content).questions[sets.value];
    prompt.value = set.prompts[stageSelect.selectedIndex];
    $("#contentQuestionLocation").textContent = `${sets.selectedOptions[0].text} · ${stageSelect.selectedOptions[0].text} · 静息十字后的题目页`;
    caseText.value = set.caseText;
    caseField.classList.toggle("is-hidden", stageSelect.value !== "analogy");
  }

  function fillFields() {
    const displayed = comparing ? release.content : content;
    const selectedStage = stageSelect.value;
    stageSelect.replaceChildren(...stages.map(({ key }, index) => new Option(`${stageLabel(index)} · ${displayed.stages[index]}`, key)));
    if (selectedStage) stageSelect.value = selectedStage;
    for (const [index, field] of [...stageNames.querySelectorAll("input")].entries()) {
      field.value = displayed.stages[index];
    }
    if (pages[activePage]) showInstructions();
    else setReadOnly();
    showVersion();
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
      stageSelect.options[index].text = `${stageLabel(index)} · ${input.value}`;
    });
    stageNames.append(field(stageLabel(index), input));
  }

  function draftKey(version) {
    return `fieldwork:task-content-draft:${location.pathname}:v${version}`;
  }

  function readDraft() {
    try {
      const stored = JSON.parse(localStorage.getItem(draftKey(release.version)));
      if (stored?.questions && stored.instructions && Array.isArray(stored.stages)) {
        const instructions = { ...release.content.instructions, ...stored.instructions };
        for (const mode of modesInEditor) {
          instructions[`questionHint${mode}`] = stored.instructions[`questionHint${mode}`] ?? instructions[`mode${mode}`];
        }
        return { ...stored, instructions };
      }
    } catch { /* Local storage may be disabled. */ }
    return null;
  }

  function setReadOnly() {
    for (const field of $("#contentFields").querySelectorAll("input, textarea")) field.readOnly = comparing;
    editor.querySelector(".prompt-editor-actions").classList.toggle("is-hidden", comparing);
    $("#contentCompare").textContent = comparing ? "返回编辑" : "查看已发布版";
  }

  function showVersion() {
    const saved = release.draft;
    const version = `已发布 v${release.version}`;
    const stamp = saved ? new Date(saved.savedAt).toLocaleString("zh-CN", { hour12: false }) : "";
    const source = saved ? `共享草稿 #${release.revision} · ${stamp}` : "从已发布版编辑";
    $("#taskContentVersion").textContent = comparing ? `${version} · 只读` : `${version} · ${source}${dirty ? " · 未保存" : ""}`;
    $("#contentDiscard").classList.toggle("is-hidden", !saved);
    $("#contentImport").classList.toggle("is-hidden", !localDraft);
    $("#contentCompare").classList.toggle("is-hidden", !saved && !dirty);
    $("#contentPublish").disabled = !dirty && !saved;
    $("#contentSaveDraft").disabled = !dirty;
  }

  function loadRelease(published) {
    release = published;
    localDraft = readDraft();
    comparing = dirty = false;
    content = structuredClone(release.draft?.content ?? release.content);
    fillFields();
  }

  function markDirty() {
    dirty = true;
    status.textContent = "";
    showVersion();
  }

  open.addEventListener("click", async () => {
    if (state.participantId || dialog.open) return;
    controller?.abort();
    const session = controller = new AbortController();
    comparing = dirty = false;
    editor.classList.add("is-hidden");
    editor.disabled = close.disabled = false;
    status.textContent = "正在读取已发布版和共享草稿…";
    dialog.showModal();
    try {
      const published = await requestExperimentApi("task-content/draft", { signal: session.signal });
      if (session.signal.aborted) return;
      activePage = "questions";
      loadRelease(published);
      selectPage("questions");
      editor.classList.remove("is-hidden");
      status.textContent = release.draft ? "已载入共享草稿。点击「查看已发布版」可核对新场次使用的文字。" : "";
      tabs.querySelector("button").focus();
    } catch (error) {
      if (!session.signal.aborted) status.textContent = error.message;
    }
  });

  function allowClose() {
    return !editor.disabled && (!dirty || confirm("还有未保存的修改。要放弃这些修改并关闭吗？"));
  }
  close.addEventListener("click", () => { if (allowClose()) dialog.close(); });
  dialog.addEventListener("cancel", event => { if (!allowClose()) event.preventDefault(); });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    controller?.abort();
    editor.classList.add("is-hidden");
    editor.disabled = close.disabled = false;
    status.textContent = "";
    release = content = controller = localDraft = null;
    comparing = dirty = false;
  });
  tabs.addEventListener("click", event => {
    const button = event.target.closest("[data-content-page]");
    if (button) selectPage(button.dataset.contentPage);
  });
  sets.addEventListener("change", showQuestion);
  stageSelect.addEventListener("change", showQuestion);
  prompt.addEventListener("input", () => { content.questions[sets.value].prompts[stageSelect.selectedIndex] = prompt.value; });
  caseText.addEventListener("input", () => { content.questions[sets.value].caseText = caseText.value; });

  locationSelect.addEventListener("change", showInstructions);
  $("#contentFields").addEventListener("input", event => {
    if (event.target.matches("textarea, input")) markDirty();
  });

  $("#contentCompare").addEventListener("click", () => {
    comparing = !comparing;
    fillFields();
    status.textContent = comparing ? "正在查看已发布版。返回编辑后可继续修改草稿。" : "";
  });

  $("#contentImport").addEventListener("click", () => {
    if (!localDraft || !confirm("要把本机草稿载入编辑区吗？这会替换当前编辑区的内容，保存前其他人看不到。")) return;
    content = structuredClone(localDraft);
    markDirty();
    fillFields();
    status.textContent = "已导入本机草稿，请核对后再保存或发布。";
  });

  async function save(action) {
    if (editor.disabled || comparing || !release) return;
    const publish = action === "publish";
    const discard = action === "discard";
    if (discard && !confirm("要撤回所有编辑者可见的共享草稿，并放弃当前修改吗？已发布版将继续使用。")) return;
    if (publish && !confirm(`将编辑区的全部内容发布到全站，供新场次使用。确认发布 v${release.version + 1} 吗？`)) return;
    const session = controller;
    editor.disabled = close.disabled = true;
    status.textContent = publish ? "正在发布…" : "正在同步共享草稿…";
    try {
      const response = await requestExperimentApi(publish ? "task-content/publish" : "task-content/draft", {
        signal: session.signal, method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseVersion: release.version, revision: release.revision,
          ...(discard ? { discard } : { content }) })
      });
      if (session.signal.aborted) return;
      if (publish) {
        loadRelease({ ...response, draft: null, revision: 0 });
        status.textContent = `已发布 v${release.version}，所有新场次将使用此版本。`;
      } else {
        release.revision = response.revision;
        release.draft = discard ? null : { content: structuredClone(content), savedAt: response.savedAt };
        content = structuredClone(release.draft?.content ?? release.content);
        dirty = false;
        fillFields();
        status.textContent = discard ? "已撤回共享草稿。" : "共享草稿已保存。其他编辑者重新打开即可查看。";
      }
    } catch (error) {
      if (!session.signal.aborted) {
        status.textContent = error.message;
        if (dirty) status.textContent += " 本次修改仍在编辑区。";
      }
    } finally {
      if (controller === session) editor.disabled = close.disabled = false;
    }
  }

  $("#contentSaveDraft").addEventListener("click", () => save("draft"));
  $("#contentDiscard").addEventListener("click", () => save("discard"));
  $("#contentPublish").addEventListener("click", () => save("publish"));
})();

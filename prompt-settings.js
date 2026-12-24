"use strict";

(() => {
  const dialog = $("#promptSettingsDialog");
  const editor = $("#promptEditor");
  const modeTabs = $("#promptModeTabs");
  const role = $("#promptRole");
  const format = $("#promptFormat");
  const testStage = $("#promptTestStage");
  const testTask = $("#promptTestTask");
  const testInput = $("#promptTestInput");
  const testOutput = $("#promptTestOutput");
  const introMode = $("#introSettingsMode");
  const introText = $("#introSettingsText");
  const introPreview = $("#introPreview");
  const status = $("#promptSettingsStatus");
  const draftKey = "fieldwork:prompt-drafts:" + location.pathname;
  let mode = "C";
  let release = null;
  let drafts = null;
  let controller = null;
  let sampleContent = null;
  let introRelease = null;
  let introDraft = null;

  function request(path, body) {
    const options = { signal: controller.signal };
    if (body !== undefined) {
      options.headers = { "Content-Type": "application/json" };
      options.method = "POST";
      options.body = JSON.stringify(body);
    }
    return requestExperimentApi("prompt-settings" + path + "?protocol=cpg", options);
  }

  function loadDrafts(published) {
    try {
      const stored = JSON.parse(localStorage.getItem(draftKey));
      if (stored?.baseVersion === published.version && Object.keys(published.prompts).every(id =>
        typeof stored.prompts?.[id]?.role === "string" && typeof stored.prompts[id].format === "string"
      )) return stored.prompts;
    } catch { /* Storage can be disabled in private browser settings. */ }
    return structuredClone(published.prompts);
  }

  function showSampleTask() {
    const task = questionAt(primaryQuestionSets.find(set => set.mode === mode), testStage.selectedIndex, sampleContent);
    testTask.value = fullQuestionText(task);
    testOutput.textContent = "";
  }

  function selectMode(nextMode) {
    mode = nextMode;
    role.value = drafts[mode].role;
    format.value = drafts[mode].format;
    for (const button of modeTabs.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.promptMode === mode));
    }
    showSampleTask();
  }

  function showRelease(published) {
    if (aiModes.some(id => !published.prompts?.[id])) {
      throw new Error("C／P／G 实验服务正在更新，请稍后重试。");
    }
    release = published;
    drafts = loadDrafts(published);
    $("#promptVersionLabel").textContent = `已发布 v${published.version}`;
    selectMode(mode);
  }

  function showIntro() {
    introText.value = introDraft.instructions[introMode.value];
    renderIntro(introPreview, introText.value);
  }

  function updateIntro() {
    introDraft.instructions[introMode.value] = introText.value;
    renderIntro(introPreview, introText.value);
  }

  function toggleIntroBold() {
    const start = introText.selectionStart;
    const end = introText.selectionEnd;
    if (start === end) {
      introText.focus();
      status.textContent = "请先选中要加粗的文字。";
      return;
    }

    const selected = introText.value.slice(start, end);
    const marker = "**";
    const wrapped = start >= marker.length &&
      introText.value.slice(start - marker.length, start) === marker &&
      introText.value.slice(end, end + marker.length) === marker;
    if (wrapped) {
      introText.setRangeText(selected, start - marker.length, end + marker.length, "select");
    } else {
      if (introText.value.length + 2 * marker.length > introText.maxLength) {
        status.textContent = "介绍文字已达长度上限。请缩短后再加粗。";
        return;
      }
      introText.setRangeText(marker + selected + marker, start, end, "end");
      introText.setSelectionRange(start + marker.length, end + marker.length);
    }
    status.textContent = "";
    introText.focus();
    updateIntro();
  }

  async function runEditorAction(progress, action) {
    if (editor.disabled || !release) return;
    const session = controller;
    editor.disabled = true;
    status.textContent = progress;
    try {
      await action(session);
    } catch (error) {
      if (!session.signal.aborted) status.textContent = error.message;
    } finally {
      if (controller === session) editor.disabled = false;
    }
  }

  els.promptSettings.addEventListener("click", async () => {
    if (state.participantId || dialog.open) return;
    const session = controller = new AbortController();
    dialog.showModal();
    status.textContent = "正在加载已发布的提示词…";
    try {
      const [published, taskContent] = await Promise.all([
        request(""), requestExperimentApi("task-content", { signal: session.signal })
      ]);
      if (session.signal.aborted) return;
      sampleContent = taskContent.content;
      introRelease = taskContent;
      introDraft = structuredClone(taskContent.content);
      showIntro();
      testStage.replaceChildren(...stages.map((stage, index) => new Option(sampleContent.stages[index], stage.key)));
      showRelease(published);
      editor.classList.remove("is-hidden");
      status.textContent = "";
      role.focus();
    } catch (error) {
      if (!session.signal.aborted) status.textContent = error.message;
    }
  });
  $("#closePromptSettings").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    controller?.abort();
    controller = null;
    release = drafts = sampleContent = introRelease = introDraft = null;
    mode = "C";
    editor.classList.add("is-hidden");
    editor.disabled = false;
    for (const field of [role, format, testInput, testTask, introText]) field.value = "";
    introPreview.replaceChildren();
    testOutput.textContent = status.textContent = "";
  });
  modeTabs.addEventListener("click", event => {
    const tab = event.target.closest("[data-prompt-mode]");
    if (tab && drafts) selectMode(tab.dataset.promptMode);
  });
  role.addEventListener("input", () => { drafts[mode].role = role.value; });
  format.addEventListener("input", () => { drafts[mode].format = format.value; });
  testStage.addEventListener("change", showSampleTask);
  introMode.addEventListener("change", showIntro);
  introText.addEventListener("input", updateIntro);
  $("#introBold").addEventListener("click", toggleIntroBold);
  $("#introPublish").addEventListener("click", () => runEditorAction("正在发布模式介绍…", async session => {
    const published = await requestExperimentApi("task-content/publish", {
      signal: session.signal, method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ baseVersion: introRelease.version, content: introDraft })
    });
    if (session.signal.aborted) return;
    introRelease = published;
    introDraft = structuredClone(published.content);
    showIntro();
    status.textContent = `模式介绍已发布至文案 v${published.version}。`;
  }));
  $("#promptSaveDraft").addEventListener("click", () => {
    try {
      localStorage.setItem(draftKey, JSON.stringify({ baseVersion: release.version, prompts: drafts }));
      status.textContent = "草稿已保存在当前浏览器。";
    } catch {
      status.textContent = "浏览器暂时无法保存本机草稿。";
    }
  });
  $("#promptTestButton").addEventListener("click", () => runEditorAction("正在生成测试回复…", async session => {
    testOutput.textContent = "";
    const reply = await request("/test", {
      condition: mode,
      draft: drafts[mode],
      stage: testStage.selectedOptions[0].text,
      taskPrompt: testTask.value,
      participantInput: testInput.value
    });
    if (session.signal.aborted) return;
    testOutput.textContent = reply.text;
    status.textContent = "测试回复已生成。";
  }));
  $("#promptPublish").addEventListener("click", () => runEditorAction("正在发布…", async session => {
    const published = await request("/publish", { baseVersion: release.version, prompts: drafts });
    if (session.signal.aborted) return;
    showRelease(published);
    status.textContent = `提示词已发布 v${published.version}。`;
  }));
})();

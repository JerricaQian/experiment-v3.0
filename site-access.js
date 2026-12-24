"use strict";

const aiApiUrl = String(window.FIELDWORK_CONFIG?.aiApiUrl || "").trim();
const siteAccessStorageKey = "fieldwork:site-access:" + location.pathname;
const siteAccessForm = document.querySelector("#siteAccessForm");
const sitePassword = document.querySelector("#sitePassword");
const siteAccessStatus = document.querySelector("#siteAccessStatus");
const siteAccessSubmit = siteAccessForm.querySelector("button");
let siteAccessToken = "";

function lockSite() {
  siteAccessToken = "";
  try { sessionStorage.removeItem(siteAccessStorageKey); } catch { /* Optional browser storage. */ }
  document.querySelectorAll("dialog[open]").forEach(dialog => dialog.close());
  document.body.classList.add("site-locked");
  siteAccessStatus.textContent = "请输入网站密码。";
  sitePassword.focus();
}

function unlockSite() {
  document.body.classList.remove("site-locked");
  siteAccessStatus.textContent = "";
  document.querySelector("#participantId").focus();
  document.dispatchEvent(new Event("fieldwork:unlocked"));
}

async function requestExperimentApi(path, options = {}) {
  if (!aiApiUrl) throw new Error("实验服务尚未配置。");
  const token = siteAccessToken;
  const headers = new Headers(options.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(new URL(path, aiApiUrl), { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && token && token === siteAccessToken) lockSite();
  if (!response.ok) throw new Error(data.error || "请求失败，请重试。");
  return data;
}

siteAccessForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (siteAccessSubmit.disabled) return;
  const password = sitePassword.value;
  sitePassword.value = "";
  siteAccessSubmit.disabled = true;
  siteAccessStatus.textContent = "正在验证…";
  try {
    const result = await requestExperimentApi("site-access", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }), signal: AbortSignal.timeout(12000)
    });
    if (!/^[a-f\d]{64}$/.test(result.token || "")) throw new Error("服务未返回有效的访问凭证。");
    siteAccessToken = result.token;
    try { sessionStorage.setItem(siteAccessStorageKey, siteAccessToken); } catch { /* Stay unlocked in this page. */ }
    unlockSite();
  } catch (error) {
    siteAccessStatus.textContent = error.message;
    sitePassword.focus();
  } finally {
    siteAccessSubmit.disabled = false;
  }
});

(async () => {
  try { siteAccessToken = sessionStorage.getItem(siteAccessStorageKey) || ""; } catch { /* Show the password form. */ }
  if (!siteAccessToken) return;
  siteAccessSubmit.disabled = true;
  siteAccessStatus.textContent = "正在验证…";
  try {
    const result = await requestExperimentApi("site-access", { signal: AbortSignal.timeout(12000) });
    if (result.granted !== true) throw new Error("访问凭证无效。");
    unlockSite();
  } catch {
    lockSite();
  } finally {
    siteAccessSubmit.disabled = false;
  }
})();

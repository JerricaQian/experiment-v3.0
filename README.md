# Fieldwork · 实验网站v3版本

[打开实验网站v3版本](https://jerricaqian.github.io/experiment-v3.0/)

## 实验流程

- 每位被试完成 7 轮，共 49 项任务。no AI模式进行 1 轮，C、P、G 模式各进行 2 轮。
- 各轮包含情境构建、问题定义、方案构想、类比推理、反思、方案重构与合成。默认题干和类比推理案例来自《题库.docx》。
- no AI模式先进行。T01 固定用于 no AI模式，T02 和 T03 用于 C模式，T04 和 T05 用于 P模式，T06 和 T07 用于 G模式。C、P、G 的轮次顺序、模式内的题组顺序和回答来源按被试编号分配。同一编号重开时使用相同排程。每种 AI 的同一活动在两轮中各分到一次 H（本人回答）与一次 A（AI 回答）。
- no AI模式将阶段名、题目与口述回顾分别呈现。阶段名和题目之间保留静息屏，回顾页支持键盘输入和浏览器语音转文字。C、P、G 每项任务依次显示阶段名、静息十字、题目和初步想法输入页。H 接着显示被试自己的初步想法，A 接着显示 AI 基于初步想法的回复。两种试次都提示被试继续思考，再分别进入最终想法页与口述回顾页。
- T08 和 T09 是备选题。「换题重做」使用下一套备选题重新开始当前轮，保留该轮的回答来源和换题前记录。
- 顶部按模式和实际轮次显示每项活动的 H／A、当前任务与完成状态。顶栏和结束页可导出 TXT，包含提示词版本、排程、题组、参考案例、时间锚点和已填写的回答。

- 开始 No AI 和 CPG 阶段时各有一页介绍。每轮 C、P、G 任务前显示当前 AI 的功能与对话次数。题目页和回顾页分别提示思考结束后、口述结束后敲铃。
- 按 Enter 提交填写的内容，或在 AI 回答页发送问题。输入框中可用 Shift+Enter 换行。

## 本地运行

在仓库根目录运行 `node scripts/build-preview.mjs`，再运行 `npx wrangler@4 dev --assets=./preview-dist`。本地前端和 API 使用同一网址，提示词版本保存在本机 D1。将本地入口密码 `SITE_PASSWORD` 写入未跟踪的 `.dev.vars`。测试真实 AI 回复时，在同一个文件中添加 `OPENAI_API_KEY`。

## 发布

- GitHub Pages 从本仓库的 `main` 分支发布前端，Cloudflare Worker 提供 API。旧 Worker 首页跳转到 GitHub Pages。
- 实验网站v3版本的 Worker 为 `design-cognition-experiment-v3`，使用独立的 D1 数据库 `design-cognition-prompts-v3`。
- Cloudflare Builds 使用 `JerricaQian/experiment-v3.0` 的 `main` 分支。根目录为仓库根目录，部署命令为 `npx wrangler@4 deploy`。
- 入口密码和 AI 密钥保存在 Worker 的运行时 Secret 中，名称分别为 `SITE_PASSWORD` 和 `OPENAI_API_KEY`。需要指定模型时，设置普通变量 `OPENAI_MODEL`。
- 首页的「提示词设置」可编辑、测试和发布 C、P、G 的提示词。实验开始时锁定提示词版本。
- 首页的「题目与引导语」可编辑各题组的题干、案例、阶段名和任务引导语。发布前可保存本机草稿。新实验锁定已发布的文案版本，TXT 会记录该版本。

## 验证

运行 `node --test scripts/experiment-plan.test.mjs worker/test/prompt-versions.test.mjs`，检查排程、密码验证、提示词发布和会话版本锁定。

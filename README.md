# Fieldwork · 实验网站v3版本

[打开实验网站v3版本](https://jerricaqian.github.io/experiment-v3.0/)

## 实验流程

- 每位被试先完成 7 项 No AI 独立任务，然后按《人智共创实验的七活动排程》完成六轮 C、P、G，每轮七项，共 49 项任务。按入组序号分配 S01 至 S36，第 37 位从第二周期 S01 开始。
- 正式轮次使用排程指定的 T1 至 T6。每种 AI 出现两轮，同一活动逐步分到一次 H（本人回答）与一次 A（AI 回答）。六轮活动依次为情境构建、问题定义、概念生成、类比推理、突变、反思和合成。正式题号为 1 至 42。
- No AI 依次呈现阶段名、静息、题目和口述回顾。正式轮次的 H 和 A 均在初步构思页先口述，再填写问题并完成 Pre 评分。顶部排程从入场起完整显示所有 H／A 分工。问题和 Pre 记录锁定后，任务页按排程进入对应的回答环节。被试自行回答或获取 AI 回答后，在继续构思页先口述，再填写最终想法并完成 Post 评分。两次口述与评分均单独归档并写入 TXT。
- 每一步开始时锁定本轮允许引用的已归档成果。A 请求只包含原始模式系统提示词和一条由当前题面、指定材料与原始问题构成的消息。
- 场次、已锁定的问题、AI 回复、归档成果和时间锚点保存在 D1。再次输入同一实验编号和入组序号时，可以继续上次进度，或按相同排程新开场次。旧场次记录单独保留。上一项归档成功后进入下一项。实验中或结束后可导出 TXT。T08 与 T09 仅可在进入正式轮次前用于 No AI 换题。
- 左右方向键切换页面，上下方向键敲铃，Enter 提交输入，CPG 口述框中按 Enter 移到下方的提问框或最终想法框，Shift+Enter 换行。口述回顾支持浏览器语音转文字。

## 本地运行

在仓库根目录运行 `node scripts/build-preview.mjs`，再运行 `npx wrangler@4 dev --assets=./preview-dist`。本地前端和 API 使用同一网址，提示词、题面版本和实验记录保存在本机 D1。将本地入口密码 `SITE_PASSWORD` 写入未跟踪的 `.dev.vars`。测试真实 AI 回复时，在同一个文件中添加 `OPENAI_API_KEY`。

## 发布

- GitHub Pages 从本仓库的 `main` 分支发布前端，Cloudflare Worker 提供 API。旧 Worker 首页跳转到 GitHub Pages。
- 实验网站v3版本的 Worker 为 `design-cognition-experiment-v3`，使用独立的 D1 数据库 `design-cognition-prompts-v3`。
- Cloudflare Builds 使用 `JerricaQian/experiment-v3.0` 的 `main` 分支。根目录为仓库根目录，部署命令为 `npx wrangler@4 deploy`。
- 入口密码和 AI 密钥保存在 Worker 的运行时 Secret 中，名称分别为 `SITE_PASSWORD` 和 `OPENAI_API_KEY`。需要指定模型时，设置普通变量 `OPENAI_MODEL`。
- 首页的「提示词设置」可编辑和测试提示词。正式实验调用代码中保留的原始 C、P、G 系统提示词。同一入口的「模式介绍」可以为选中的文字加粗、查看预览并发布。
- 首页的「题目与引导语」可编辑各题组的题干、案例、阶段名和任务引导语。按实验页面选择文案，C、P、G 的模式介绍与题目页提示分别编辑。保存共享草稿后其他编辑者可重新打开查看，发布后才应用于新实验。并发修改需核对最新版本，旧浏览器草稿可手动导入。新场次和「重新开始」锁定最新发布的题面与引导语，「继续上次进度」使用原场次的版本。TXT 会记录场次版本及各任务显示的阶段名。

## 验证

运行 `node --test scripts/experiment-plan.test.mjs worker/test/*.test.mjs`，检查排程、题面锁定、S01 模拟实验、模型输入和恢复流程。

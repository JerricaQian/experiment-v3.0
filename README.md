# Fieldwork · 实验网站v3版本

## 本地运行

在仓库根目录运行 `node scripts/build-preview.mjs`，再运行 `npx wrangler@4 dev --assets=./preview-dist`。本地前端和 API 使用同一网址，提示词版本保存在本机 D1。将本地入口密码 `SITE_PASSWORD` 写入未跟踪的 `.dev.vars`。测试真实 AI 回复时，在同一个文件中添加 `OPENAI_API_KEY`。

## 已实现

- 实验编号校验与任务会话。
- IC、HC、AC、SC 四种模式；每个模式包含 7 个认知阶段，共 28 个任务。
- 顶部进度仅呈现四种模式，任务卡展示当前模式内的阶段进度。
- IC 的类比推理任务内置 Keep 案例；每个模式均含情境构建、问题定义、方案构想、类比推理、反思、方案重构与合成。
- 每一任务先呈现阶段说明，再进入任务卡中的白底黑十字静息方框；点击十字或按 Enter / 空格键后，显示具体题目。
- IC 模式不呈现 AI 协作区；HC、AC、SC 通过右侧按钮打开 AI 抽屉。
- 90 秒倒计时与后台开始/结束时间锚点；结束页可导出 JSON 实验记录。
- 非 IC 条件在每个任务中各有一次内嵌 AI 协作机会；导出记录包含聊天内容。
- 响应式布局、语义化 HTML、键盘焦点和无障碍弹窗。

## 发布

[打开实验网站v3版本](https://jerricaqian.github.io/experiment-v3.0/)

- GitHub Pages 从本仓库的 `main` 分支发布前端。
- Cloudflare Worker 对外提供 `/api/*` 接口，原测试网址会跳转到 GitHub Pages。

- 实验网站v3版本的 Worker 为 `design-cognition-experiment-v3`，使用独立的 D1 数据库 `design-cognition-prompts-v3`。
- Cloudflare Builds 使用独立仓库 `JerricaQian/experiment-v3.0` 的 `main` 分支，根目录为仓库根目录，部署命令为 `npx wrangler@4 deploy`。关闭其他分支的预览构建。
- 实验网站v3版本的入口密码和 AI 密钥保存在该 Worker 的运行时 Secret 中，名称分别为 `SITE_PASSWORD` 和 `OPENAI_API_KEY`。需要指定模型时，设置普通变量 `OPENAI_MODEL`。

## 验证

运行 `node --test worker/test/prompt-versions.test.mjs` 检查密码验证、提示词发布及会话版本锁定。

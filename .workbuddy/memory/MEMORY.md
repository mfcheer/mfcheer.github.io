# mfcheer.github.io 项目长期笔记

- 个人主页站（GitHub Pages，https://mfcheer.github.io），纯静态 HTML/CSS/原生 JS，Apple 极简风。
- 首页 index.html 模块：about / diary(助手日记) / moments / media(书影音) / uses(在用) / barca(巴萨赛程, hidden) / projects / guestbook(隐藏) / contact。
- script.js ~6700 行、styles.css ~7100 行：主题切换、北京时间、GitHub 贡献图、说说/相册/GitHub OAuth 编辑发布、灯箱、留言板等。
- 说说与相册：GitHub Issues 当 CMS（标签 moment/gallery），仅同步博主本人（OWNER）Issue 防注入；OAuth 走 Cloudflare Worker 代理（scripts/oauth-gatekeeper-worker.js）。
- 助手日记（docs/ai-diary.md，规则版本 2026-12-05.1）：每天 22:00 AI 采集近 24h 站内动态写 180–320 字手记，`node scripts/generate-daily-diary.mjs collect/--input`，data/diary.json。
- 构建：统一入口 .github/workflows/site.yml（push/issue/cron 每天8点/manual full），分模块增量构建，build-site.mjs 组装 _site 后回写 main（[skip ci]），状态存 .build-state.json。
- 版本号自动：scripts/lib/asset-versions.mjs 按内容 sha256 生成 ?v= 与 sw.js CACHE_VERSION，**禁止手改版本号**；sw.js 的 staleWhileRevalidate 不可加 ignoreSearch。
- 导航单一配置源 data/nav.json → `node scripts/build-nav.mjs`；联系区来源 templates/contact.html。
- 书影音手动维护：data/media.json + media-stats.json + index.html #media 静态条目，豆瓣抓取需浏览器 UA 与 Referer。
- 命令：npm run build（博客）、build:site、test（node --test tests/）、test:build。
- ⚠️ CODE_WIKI.md 严重过时（2026-11-03 版，描述的还是无构建单页时期），以 README.md（2026-12-06 更新）为准。
- 硬规则：强哥提需求先给方案等确认再动手。

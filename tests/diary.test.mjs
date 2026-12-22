import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

test('data/diary.json 存在且数据结构规范', () => {
  const diaryFile = path.join(ROOT_DIR, 'data', 'diary.json');
  assert.ok(fs.existsSync(diaryFile), 'data/diary.json 必须存在');

  const content = JSON.parse(fs.readFileSync(diaryFile, 'utf-8'));
  assert.ok(Array.isArray(content), '日记数据必须为数组格式');
  assert.ok(content.length >= 1, '必须包含至少一条真实日记记录');

  for (const entry of content) {
    assert.ok(entry.date && /^\d{4}-\d{2}-\d{2}$/.test(entry.date), `日期格式必须符合 YYYY-MM-DD: ${entry.date}`);
    assert.ok(entry.dayOfWeek, '必须包含星期属性');
    if (entry.mood !== undefined) {
      assert.ok(entry.mood.label && entry.mood.emoji && (entry.mood.score === undefined || typeof entry.mood.score === 'number'), '存在心绪字段时结构必须完整');
    }
    assert.ok(entry.stats && typeof entry.stats.moments === 'number', '统计必须包含说说计数');
    assert.ok(typeof entry.content === 'string', '正文必须为字符串');
    assert.ok(typeof entry.footnote === 'string', '注脚必须为字符串');
  }
});

test('index.html 包含 AI 助手随身手账组件、便签层叠容器、挂载节点与AI生成提示', () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf-8');
  assert.ok(html.includes('class="glass card-diary"'), '必须包含 card-diary 容器');
  assert.ok(html.includes('id="diaryDeckContainer"'), '必须包含便签层叠容器 diaryDeckContainer');
  assert.ok(html.includes('class="diary-stack-layer"'), '必须包含底层便签纸张边缘 diary-stack-layer');
  // 已精简移除：右上角日期指示器
  assert.ok(html.includes('id="diaryPunchline"'), '必须包含金句 punchline 容器');
  assert.ok(html.includes('id="diaryContent"'), '必须包含日记正文容器');
  assert.ok(html.includes('id="diaryFootnote"'), '必须包含注脚容器');
  assert.ok(html.includes('class="diary-ai-notice"'), '必须包含 AI 自动生成提示');
  assert.ok(html.includes('<h2>助手日记</h2>'), '组件标题必须为 助手日记');
  assert.ok(html.includes('class="diary-spine"'), '必须包含书脊装订压痕 diary-spine');
  assert.ok(html.includes('id="diaryEntryDate"'), '必须包含日记内页日期 diaryEntryDate');
  // 已精简移除：日记心绪标签
  assert.ok(html.includes('id="diaryUnderPage"'), '必须包含双页翻书露出底层页面 diaryUnderPage');
  // 已精简移除：右上角翻页按钮
  // 已精简移除：右上角翻页按钮
  assert.ok(html.includes('id="diaryTouchPrev"'), '必须包含触屏左侧翻页轻触区 diaryTouchPrev');
  assert.ok(html.includes('id="diaryTouchNext"'), '必须包含触屏右侧翻页轻触区 diaryTouchNext');
});

test('styles.css 包含手账样式、呼吸灯、便签层叠、拖拽抓手与平滑过渡', () => {
  const css = fs.readFileSync(path.join(ROOT_DIR, 'styles.css'), 'utf-8');
  assert.ok(css.includes('.card-diary'), '必须定义 .card-diary');
  assert.ok(css.includes('.diary-deck-container'), '必须定义便签层叠容器样式');
  assert.ok(css.includes('.diary-stack-layer'), '必须定义底层便签层叠厚度样式');
  assert.ok(css.includes('html[data-theme="dark"] .diary-stack-layer'), '深色模式下必须适配暗灰纸边样式，避免露白');
  assert.ok(css.includes('.diary-under-page'), '必须定义底层页面样式 .diary-under-page');
  assert.ok(css.includes('.diary-punchline'), '必须定义金句样式');
  assert.ok(css.includes('@keyframes diaryPulse'), '必须包含呼吸灯动画');
  assert.ok(css.includes('cursor: default') || css.includes('cursor: pointer'), '必须定义鼠标手势');
  assert.ok(css.includes('.diary-spine'), '必须定义书脊样式 .diary-spine');
  assert.ok(css.includes('.diary-nav-btn'), '必须定义翻页按钮样式 .diary-nav-btn');
  assert.ok(css.includes('.diary-touch-zone'), '必须定义左右轻触翻页区域样式 .diary-touch-zone');
  assert.ok(css.includes('prefers-reduced-motion') && css.includes('.diary-body-wrap'), '必须针对减弱动态效果优化 .diary-body-wrap 动画');
});

test('script.js 包含手账加载、层叠物理手势（触屏/PC拖拽/滚轮）与管家私语互动彩蛋', () => {
  const script = fs.readFileSync(path.join(ROOT_DIR, 'script.js'), 'utf-8');
  assert.ok(script.includes('initDiaryCard'), '必须定义 initDiaryCard 函数');
  assert.ok(script.includes('data/diary.json'), '必须异步拉取 data/diary.json');
  assert.ok(script.includes('formatHumanDate'), '必须包含人性化日期转换函数');
  assert.ok(script.includes('diaryPunchline'), '必须渲染金句');
  assert.ok(script.includes('flipEarlier'), '必须包含左右点击翻页');
  assert.ok(script.includes('renderUnderEntry'), '必须支持底层新页预填与掀起双页层次渲染');
  assert.ok(script.includes('touchstart'), '必须监听 touchstart 触屏滑动');
  assert.ok(script.includes('mousedown'), '必须监听 mousedown PC端拖拽');
  assert.ok(script.includes('wheel'), '必须监听 wheel 触摸板横向滚动');
  assert.ok(script.includes('lastTouchEndTime') && script.includes('FLIP_COOLDOWN_MS'), '必须包含触屏合成事件过滤与翻页冷却防抖逻辑以防手机双跳');
  assert.ok(script.includes('ArrowLeft') && script.includes('ArrowRight'), '必须支持键盘左右方向键翻页');
  assert.ok(script.includes('window.getSelection'), '必须包含文本选区检测与划词保护，避免拖选误翻');
  assert.ok(script.includes('hasActiveTextSelection'), '必须包含独立活动选区保护判定，防止已有选区时键盘与点击误翻');
  assert.ok(script.includes('Intl.Segmenter'), '双击选词必须支持分词器精确选择单词或词组，避免整段选中');
  assert.ok(script.includes('isMotionReduced') || script.includes('prefers-reduced-motion'), '必须检测并支持无障碍减弱动态效果');
  assert.ok(script.includes('cancelPendingClick') && script.includes('clickTimer'), '必须包含单击延时防抖与双击选词冲突规避逻辑');
});

test('formatHumanDate 具备动态自然日历适配能力（今天/昨天/前天/跨年），杜绝按数组索引写死', () => {
  const script = fs.readFileSync(path.join(ROOT_DIR, 'script.js'), 'utf-8');
  assert.ok(script.includes('getBeijingDateStr'), '必须包含获取北京时间日期函数');
  assert.ok(script.includes('dayDiff'), '必须基于自然天数差计算相对日期');

  // 提取 formatHumanDate 与 getBeijingDateStr 进行动态执行测试
  const funcMatch = script.match(/function getBeijingDateStr[\s\S]*?function formatHumanDate[\s\S]*?\n    \}/);
  assert.ok(funcMatch, '必须能成功提取 formatHumanDate 实现');

  const ctx = {};
  const fn = new Function('ctx', funcMatch[0] + '\nctx.formatHumanDate = formatHumanDate;\nctx.getBeijingDateStr = getBeijingDateStr;');
  fn(ctx);

  const mockBaseDate = new Date('2026-11-12T10:00:00+08:00');
  assert.equal(ctx.formatHumanDate('2026-11-12', mockBaseDate), '今天', '当天记录必须显示为 今天');
  assert.equal(ctx.formatHumanDate('2026-11-11', mockBaseDate), '昨天', '昨日记录必须动态适配为 昨天');
  assert.equal(ctx.formatHumanDate('2026-11-10', mockBaseDate), '前天', '前日记录必须动态适配为 前天');
  assert.equal(ctx.formatHumanDate('2026-11-09', mockBaseDate), '11月9日', '同年前日之前记录显示为 M月D日');
  assert.equal(ctx.formatHumanDate('2025-11-09', mockBaseDate), '2025年11月9日', '跨年记录显示为 YYYY年M月D日');
});

test('素材采集按近 24 小时时间窗口筛选，并提供多模态视觉路径与证据边界', async () => {
  const { getBeijingDateInfo, getTimeWindow24h, collect } = await import('../scripts/generate-daily-diary.mjs');
  assert.equal(getBeijingDateInfo(new Date('2026-11-09T16:01:00Z')).dateStr, '2026-11-10');
  const win = getTimeWindow24h('2026-11-18', 22);
  assert.equal(win.endTime.getTime() - win.startTime.getTime(), 24 * 60 * 60 * 1000, '窗口必须精确为 24 小时');
  const sample = collect('2026-11-18');
  assert.ok(sample.window && sample.window.description.includes('24 小时'));
  assert.ok(sample.mediaHints.every((item) => item.verified === false));
  assert.ok(sample.photos.every((item) => item.dateMeaning.includes('非拍摄时间') && item.visionHint));
  assert.equal(Object.hasOwn(sample, 'git'), false);
  assert.throws(() => collect('2026-02-30'), /无效日期/);
});

test('文章采集按索引里的北京时间时分归入对应日记窗口', async () => {
  const { collect } = await import('../scripts/generate-daily-diary.mjs');
  // 合成文章索引：不依赖任何真实文章存活（真实文章随时可能被下架转 draft，
  // 此前夹具引用 silicon-valley-tiger-kunlun 下架后导致 CI npm test 失败）
  const posts = [
    { url: '/blog/window-test-late/', dateText: '2026/11/12 20:45' },
    { url: '/blog/window-test-early/', dateText: '2026/11/12 19:30' },
    { url: '/blog/window-test-legacy/', dateText: '2026/11/12 21:00', tags: ['历史文章'] },
    { url: '/blog/window-test-badtime/', dateText: 'not-a-date' }
  ];
  const opts = { posts };

  // 默认 22:00 窗口（2026-11-11 22:00 ~ 2026-11-12 22:00）：两篇当日文章都进，历史标签与无效时间被排除
  assert.equal(collect('2026-11-12', opts).posts.find((post) => post.url === '/blog/window-test-late/')?.dateText, '2026/11/12 20:45');
  assert.ok(collect('2026-11-12', opts).posts.some((post) => post.url === '/blog/window-test-early/'));
  assert.ok(!collect('2026-11-12', opts).posts.some((post) => post.url === '/blog/window-test-legacy/'));
  assert.ok(!collect('2026-11-12', opts).posts.some((post) => post.url === '/blog/window-test-badtime/'));

  // 20:00 窗口边界：20:45 属于次日窗口，19:30 属于当日窗口
  assert.ok(!collect('2026-11-12', { ...opts, targetHour: 20 }).posts.some((post) => post.url === '/blog/window-test-late/'));
  assert.ok(collect('2026-11-13', { ...opts, targetHour: 20 }).posts.some((post) => post.url === '/blog/window-test-late/'));
  assert.ok(collect('2026-11-12', { ...opts, targetHour: 20 }).posts.some((post) => post.url === '/blog/window-test-early/'));
  assert.ok(!collect('2026-11-13', { ...opts, targetHour: 20 }).posts.some((post) => post.url === '/blog/window-test-early/'));
});

test('成稿覆盖保留其他日期，非法批次和损坏旧文件均不写入', async () => {
  const { run } = await import('../scripts/generate-daily-diary.mjs');
  const os = await import('node:os');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'diary-test-'));
  const targetPath = path.join(directory, 'diary.json');
  const originals = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'data/diary.json'), 'utf8'));
  const nextDate = new Date(`${originals[0].date}T12:00:00+08:00`);
  nextDate.setDate(nextDate.getDate() + 1);
  const now = nextDate;
  const futureDate = new Date(nextDate);
  futureDate.setDate(futureDate.getDate() + 1);
  const futureDateStr = futureDate.toISOString().slice(0, 10);
  try {
    fs.writeFileSync(targetPath, JSON.stringify(originals));
    const { commits, ...stats } = originals[0].stats;
    const entries = { ...originals[0], stats, punchline: '覆盖后的具体发现' };
    const updated = run({ entries, targetPath, allowHistory: true, now });
    assert.equal(updated.length, originals.length);
    assert.equal(updated[0].punchline, entries.punchline);
    assert.deepEqual(updated.slice(1), originals.slice(1));
    const before = fs.readFileSync(targetPath, 'utf8');
    for (const invalid of [
      [entries, { ...originals[1], content: '  ' }],
      [entries, entries],
      [{ ...entries, date: futureDateStr }],
      [{ ...entries, sources: [] }],
      [{ ...entries, stats: { ...entries.stats, commits: 1 } }]
    ]) {
      assert.throws(() => run({ entries: invalid, targetPath, allowHistory: true, now }));
      assert.equal(fs.readFileSync(targetPath, 'utf8'), before);
    }
    assert.throws(() => run({ entries, targetPath, now }), /历史重写/);
    assert.throws(() => run({ targetPath }), /脚本不生成文章/);
    assert.equal(fs.readFileSync(targetPath, 'utf8'), before);
    fs.writeFileSync(targetPath, '{broken');
    assert.throws(() => run({ entries, targetPath, allowHistory: true, now }));
    assert.equal(fs.readFileSync(targetPath, 'utf8'), '{broken');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('全部手账符合新规则的字数、来源、版本及日期唯一降序要求，且末尾均无句号', async () => {
  const { validateEntry, PROMPT_VERSION } = await import('../scripts/generate-daily-diary.mjs');
  const entries = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'data/diary.json'), 'utf8'));
  // 版本号只校验格式与范围（历史最早版本 ~ 当前版本），不再维护逐项白名单：
  // 每改一次规则都要往白名单里补一个旧版本号，既繁琐又容易漏。
  const EARLIEST_PROMPT_VERSION = '2026-11-17';
  const MODERN_FIELDS_SINCE = '2026-12-04';
  for (const entry of entries) {
    validateEntry(entry);
    assert.match(entry.promptVersion, /^\d{4}-\d{2}-\d{2}(?:\.\d+)?$/, `${entry.date} 规则版本号格式错误`);
    assert.ok(entry.promptVersion >= EARLIEST_PROMPT_VERSION, `${entry.date} 规则版本早于可追溯范围`);
    assert.ok(entry.promptVersion <= PROMPT_VERSION, `${entry.date} 规则版本晚于当前版本 ${PROMPT_VERSION}`);
    if (entry.promptVersion !== EARLIEST_PROMPT_VERSION) {
      assert.equal(Object.hasOwn(entry.stats, 'commits'), false);
    }
    if (entry.promptVersion >= MODERN_FIELDS_SINCE) {
      assert.equal(Object.hasOwn(entry, 'mood'), false, `${entry.date} 新版成稿不应包含冗余 mood 占位字段`);
      assert.equal(Object.hasOwn(entry, 'note'), false, `${entry.date} 新版成稿不应包含冗余 note 占位字段`);
      assert.notEqual(entry.weather, '未核实', `${entry.date} 新版成稿不应写入「未核实」占位天气`);
    }
    assert.ok(!entry.punchline.trim().endsWith('。'), `${entry.date} punchline 末尾不得以句号结束`);
    assert.ok(!entry.content.trim().endsWith('。'), `${entry.date} content 末尾不得以句号结束`);
  }
  // 校验带句号时会被严格拦截
  assert.throws(() => validateEntry({ ...entries[0], punchline: entries[0].punchline + '。' }), /句号/);
  assert.throws(() => validateEntry({ ...entries[0], content: entries[0].content + '。' }), /句号/);
  const shortEntry = {
    date: entries[0].date,
    dayOfWeek: entries[0].dayOfWeek,
    stats: { moments: 1, photos: 0, media: 0 },
    punchline: '只保留必要字段的精简短记',
    content: '他晒的可乐是无糖的',
    footnote: '无糖可乐',
    generatedAt: entries[0].generatedAt,
    promptVersion: PROMPT_VERSION,
    sources: entries[0].sources
  };
  assert.equal(validateEntry(shortEntry), shortEntry);
  assert.equal(validateEntry({ ...shortEntry, content: '字'.repeat(320) }).content.length, 320);
  assert.throws(() => validateEntry({ ...shortEntry, content: '字'.repeat(321) }), /最多 320 字/);
  assert.throws(() => validateEntry({ ...shortEntry, content: '一\n\n二\n\n三\n\n四' }), /最多 320 字、3 段/);
  assert.doesNotThrow(() => validateEntry({ ...shortEntry, content: '第一行\n第二行' }), '单换行不分段，应视作 1 段');

  const dates = entries.map((entry) => entry.date);
  assert.equal(new Set(dates).size, dates.length);
  assert.deepEqual(dates, [...dates].sort().reverse());
});

test('写作规则文档的版本号必须与脚本 PROMPT_VERSION 一致', async () => {
  const { PROMPT_VERSION } = await import('../scripts/generate-daily-diary.mjs');
  const doc = fs.readFileSync(path.join(ROOT_DIR, 'docs', 'ai-diary.md'), 'utf8');
  const match = doc.match(/规则版本：(\d{4}-\d{2}-\d{2}(?:\.\d+)?)/);
  assert.ok(match, 'docs/ai-diary.md 首段必须写明「规则版本：YYYY-MM-DD」');
  assert.equal(match[1], PROMPT_VERSION, '规则文档与脚本版本号不一致：改规则时两处要一起改');
});

test('结尾句号等违规直接报错并保留原文件，脚本不再静默改写正文', async () => {
  const mod = await import('../scripts/generate-daily-diary.mjs');
  const os = await import('node:os');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'diary-reject-'));
  const targetPath = path.join(directory, 'diary.json');
  const originals = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'data', 'diary.json'), 'utf8'));
  fs.writeFileSync(targetPath, JSON.stringify(originals));
  const before = fs.readFileSync(targetPath, 'utf8');
  const latest = originals[0];
  const now = new Date(`${latest.date}T12:00:00+08:00`);
  const base = { ...latest, promptVersion: mod.PROMPT_VERSION };
  try {
    assert.throws(
      () => mod.run({ entries: { ...base, content: '他今天只留了一句话。' }, targetPath, allowHistory: true, now }),
      /句号/,
      '正文结尾的句号必须报错，而不是被脚本悄悄删除'
    );
    assert.throws(
      () => mod.run({ entries: { ...base, punchline: '一句带句号的总结。' }, targetPath, allowHistory: true, now }),
      /句号/
    );
    assert.equal(fs.readFileSync(targetPath, 'utf8'), before, '校验失败时不得改写文件');
    // 段间必须空行：单换行只算一段，四段空行分隔会被拒绝
    assert.doesNotThrow(() => mod.validateEntry({ ...base, content: '第一行\n第二行' }));
    assert.throws(() => mod.validateEntry({ ...base, content: '一\n\n二\n\n三\n\n四' }), /空行/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});


test('助手日记列表页 (/diary/) 结构、默认全文阅读、月历抽屉与样式交互就绪', () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, 'diary', 'index.html'), 'utf8');
  assert.ok(html.includes('id="diaryArchiveFeed"'), 'diary/index.html 必须包含主列表容器');
  assert.ok(html.includes('id="diarySearchInput"'), 'diary/index.html 必须包含搜索框');
  assert.ok(html.includes('id="diaryViewFullBtn"') && html.includes('aria-pressed="true"'), '默认视图必须为全文展开');
  assert.ok(html.includes('id="diaryViewCompactBtn"'), '必须支持一键切换目录视图');
  assert.ok(html.includes('id="diaryCalendarDesktop"'), '桌面端必须包含侧栏月历容器');
  assert.ok(html.includes('id="diaryCalSheetBackdrop"') && html.includes('id="diaryCalendarMobile"'), '移动端必须包含底部日历抽屉');
  assert.ok(html.includes('id="diaryMobileMonths"'), '移动端必须包含横向月份胶囊容器');
  assert.ok(html.includes('id="contact"'), 'diary/index.html 必须包含全站共享联系区');

  const homeHtml = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
  assert.ok(homeHtml.includes('class="diary-all-link" href="/diary/"'), '首页手账卡片底部必须包含跳转 /diary/ 的查看全部入口');

  const css = fs.readFileSync(path.join(ROOT_DIR, 'styles.css'), 'utf8');
  assert.ok(css.includes('.container-diary'), 'styles.css 必须定义 .container-diary');
  assert.ok(css.includes('.diary-archive-layout') && css.includes('.diary-sheet'), 'styles.css 必须定义列表双栏与手账纸页样式');
  assert.ok(css.includes('.diary-cal-sheet-backdrop') && css.includes('.float-diary-cal-btn'), 'styles.css 必须定义移动端日历抽屉与悬浮按钮样式');
  assert.ok(css.includes('.diary-search input'), 'styles.css 必须把 .diary-search input 纳入移动端 16px 防缩放白名单');

  const js = fs.readFileSync(path.join(ROOT_DIR, 'script.js'), 'utf8');
  const archiveSection = js.slice(js.indexOf('function initDiaryArchivePage'));
  assert.ok(js.includes('initDiaryArchivePage'), 'script.js 必须包含 initDiaryArchivePage 逻辑');
  assert.ok(archiveSection.includes('viewMode = "full"'), '列表页默认阅读模式必须为 full');
  assert.ok(!archiveSection.includes('entry.sources'), '列表页保持像首页一样纯粹，不展示 sources 来源依据');
});


test('手记页首屏「叠本抽展」FLIP 入场、骨架纸页与滚动阻尼吸附动效就绪', () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, 'diary', 'index.html'), 'utf8');
  assert.ok(html.includes('class="diary-archive-skeleton"'), 'diary/index.html 必须包含手账骨架纸页占位');
  assert.ok(html.includes('class="diary-skeleton-sheet"'), '必须包含带书脊的骨架纸页条目');

  const css = fs.readFileSync(path.join(ROOT_DIR, 'styles.css'), 'utf8');
  assert.ok(css.includes('.diary-archive-feed[data-diary-intro="pending"]'), 'styles.css 必须支持 pending 防首帧闪烁');
  assert.ok(css.includes('.diary-archive-feed[data-diary-intro="stacked"]'), 'styles.css 必须包含手账叠放状态');
  assert.ok(css.includes('.diary-archive-feed[data-diary-intro="spreading"]'), 'styles.css 必须包含抽展落平状态');
  assert.ok(css.includes('.diary-sheet.diary-sheet-float') && css.includes('.diary-sheet.diary-sheet-float.diary-absorbed'), 'styles.css 必须包含首屏以下纸页阻尼吸附样式');
  assert.ok(css.includes('@keyframes diaryExpandReveal'), 'styles.css 必须包含目录模式展开正文淡入关键帧');

  const js = fs.readFileSync(path.join(ROOT_DIR, 'script.js'), 'utf8');
  const archiveSection = js.slice(js.indexOf('function initDiaryArchivePage'));
  assert.ok(archiveSection.includes('FOLIO_STACK_SLOTS'), '必须定义手账叠本槽位 FOLIO_STACK_SLOTS');
  assert.ok(archiveSection.includes('playDiaryFolioIntro'), '必须包含首屏叠本抽展函数 playDiaryFolioIntro');
  assert.ok(archiveSection.includes('cleanupDiaryIntro'), '必须在结束/筛选/切视图/跳转时清理临时入场状态');
  assert.ok(archiveSection.includes('setupDiaryFloatReveal'), '必须包含首屏以下滚动阻尼吸附观察器');
  assert.ok(archiveSection.includes('event.persisted'), '必须支持 bfcache 返回时重播首屏叠本抽展');
  assert.ok(!archiveSection.includes('activePill.scrollIntoView'), '禁止对移动端月份胶囊调用 scrollIntoView，避免连带将整页滚回顶部');
  assert.ok(archiveSection.includes('mobileMonthsEl.scrollTo') && archiveSection.includes('suppressScrollSpyUntil'), '横向月份定位必须仅滚动横向容器，并在程序化滚动期间抑制 ScrollSpy 抢占');
});

test('手记页右侧随行索引栏粘性轨道、正在翻阅状态卡、随机翻篇与日历悬停预览就绪', () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, 'diary', 'index.html'), 'utf8');
  assert.ok(html.includes('id="diaryAsideSticky"'), 'diary/index.html 必须包含右侧粘性容器');
  assert.ok(html.includes('id="diaryReadingCard"'), 'diary/index.html 必须包含「正在翻阅」随行状态卡');
  assert.ok(html.includes('class="diary-aside-hints"'), 'diary/index.html 必须包含键盘快捷键轻提示');

  const css = fs.readFileSync(path.join(ROOT_DIR, 'styles.css'), 'utf8');
  const htmlBodyStart = css.indexOf('html,\nbody {');
  const htmlBodyRule = css.slice(htmlBodyStart, css.indexOf('}', htmlBodyStart) + 1);
  assert.ok(htmlBodyRule.includes('overflow-x: clip'), 'html, body 必须使用 overflow-x: clip 避免破坏全站 position: sticky');
  const layoutStart = css.indexOf('.diary-archive-layout {');
  const layoutRule = css.slice(layoutStart, css.indexOf('}', layoutStart) + 1);
  assert.ok(layoutRule.includes('align-items: stretch'), '.diary-archive-layout 必须保持 stretch 拉伸右侧滑轨高度');
  assert.ok(css.includes('.diary-reading-card') && css.includes('.diary-reading-fill'), 'styles.css 必须定义随行状态卡与进度条样式');
  assert.ok(css.includes('.diary-cal-footer-status'), 'styles.css 必须定义日历底部预览省略样式');

  const js = fs.readFileSync(path.join(ROOT_DIR, 'script.js'), 'utf8');
  const archiveSection = js.slice(js.indexOf('function initDiaryArchivePage'));
  assert.ok(archiveSection.includes('renderReadingCard'), 'script.js 必须包含 renderReadingCard 随行状态同步逻辑');
  assert.ok(archiveSection.includes('openRandomDiary'), 'script.js 必须包含 openRandomDiary 随机翻篇逻辑');
  assert.ok(archiveSection.includes('bindCalendarPreview'), 'script.js 必须包含 bindCalendarPreview 日历悬停预览逻辑');
});

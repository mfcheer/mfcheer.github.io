import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { syncSiteChrome } from '../scripts/build-nav.mjs';
import { syncUses } from '../scripts/lib/uses.mjs';

// 验证新列表页自动沿用，以及重复同步不会累积联系区或触发无意义重建。
test('共享联系区覆盖现有及新增列表页，保留详情页边界，重复构建稳定', (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'site-chrome-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const put = (file, data) => {
        fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        fs.writeFileSync(path.join(root, file), data);
    };
    for (const file of ['data/nav.json', 'templates/contact.html']) {
        put(file, fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'));
    }
    const page = (body = '<section>列表</section>') => `<nav><ul class="nav-links"><li><a href="/#contact">联系</a></li></ul></nav>\n<main>${body}</main>\n        <footer class="footer">页脚</footer>`;
    const lists = ['index.html', 'templates/blog-list.html', 'moments/index.html', 'gallery/index.html', 'reading/index.html'];
    for (const file of lists) put(file, page());
    put('templates/post.html', page('<article>正文</article>'));
    put('privacy/index.html', '<main>隐私</main>');
    syncSiteChrome(root);
    for (const file of lists) {
        const html = fs.readFileSync(path.join(root, file), 'utf8');
        assert.equal((html.match(/id="contact"/g) || []).length, 1, file);
        assert.equal((html.match(/class="contact-icon"/g) || []).length, 6, file);
        assert.doesNotMatch(html, /id="xhsModal"/, file);
        assert.ok(html.includes('https://www.xiaohongshu.com/user/profile/583815306a6a6979390baf9a'), file);
        assert.ok(html.indexOf('id="contact"') < html.indexOf('</main>'));
        assert.doesNotMatch(html.match(/<ul class="nav-links">[\s\S]*?<\/ul>/)[0], /#contact/);
    }
    const post = fs.readFileSync(path.join(root, 'templates/post.html'), 'utf8');
    assert.doesNotMatch(post, /#contact|id="contact"|id="xhsModal"/);
    assert.equal(fs.readFileSync(path.join(root, 'privacy/index.html'), 'utf8'), '<main>隐私</main>');
    assert.deepEqual(syncSiteChrome(root), []);
});

test('全站导航栏行为一致：首页与各子页面展示五个独立专页入口（含手记）', () => {
    const navJson = JSON.parse(fs.readFileSync(new URL('../data/nav.json', import.meta.url), 'utf8'));
    assert.deepEqual(navJson.items.map(i => i.label), ['手记', '说说', '相册', '在用', '日志']);
    const momentsItem = navJson.items.find(i => i.label === '说说');
    assert.equal(momentsItem.home, '/moments/', '首页说说导航必须指向 /moments/');
    assert.equal(momentsItem.sub, '/moments/', '子页面说说导航必须指向 /moments/');
    const diaryItem = navJson.items.find(i => i.label === '手记');
    assert.equal(diaryItem.home, '/diary/', '首页手记导航必须指向 /diary/');
    assert.equal(diaryItem.sub, '/diary/', '子页面手记导航必须指向 /diary/');

    for (const file of ['../index.html', '../moments/index.html', '../gallery/index.html', '../uses/index.html', '../diary/index.html', '../templates/blog-list.html', '../templates/post.html']) {
        const html = fs.readFileSync(new URL(file, import.meta.url), 'utf8');
        const nav = html.match(/<ul class="nav-links">[\s\S]*?<\/ul>/)?.[0] || '';
        assert.match(nav, /<a href="\/diary\/"[^>]*>手记<\/a>/, `${file} 导航必须包含 /diary/ 并命名为手记`);
        assert.match(nav, /<a href="\/moments\/"[^>]*>说说<\/a>/, `${file} 导航必须包含 /moments/`);
        assert.match(nav, /<a href="\/blog\/"[^>]*>日志<\/a>/, `${file} 导航必须将 /blog/ 标为日志`);
        assert.ok(nav.indexOf('/diary/') < nav.indexOf('/moments/'), `${file} 导航中「手记」必须位于「说说」之前`);
        assert.doesNotMatch(nav, /#media|#projects|书影音|作品/, `${file} 顶部导航不再包含首页板块锚点`);
        const themeBtn = html.match(/<button[^>]*id="themeToggle"[\s\S]*?<\/button>/)?.[0] || '';
        assert.match(themeBtn, /class="theme-icon theme-icon-sun"/, `${file} 主题切换按钮必须包含太阳 SVG`);
        assert.match(themeBtn, /class="theme-icon theme-icon-moon"/, `${file} 主题切换按钮必须包含月亮 SVG`);
        assert.doesNotMatch(themeBtn, /🌙|☀️/, `${file} 主题切换按钮不应再使用原生 Emoji`);
        assert.match(html, /type="application\/atom\+xml"[^>]*href="\/atom\.xml"/, `${file} 必须声明 Atom RSS 自动发现`);
        assert.match(html, /property="og:image"/, `${file} 必须包含 og:image 分享封面`);
        assert.match(html, /localStorage\.getItem\('theme'\)/, `${file} 必须在 head 内同步执行主题防闪烁脚本`);
    }

    const sitemap = fs.readFileSync(new URL('../sitemap.xml', import.meta.url), 'utf8');
    assert.match(sitemap, /https:\/\/mfcheer\.github\.io\/gallery\//, 'sitemap.xml 必须包含 /gallery/ 一级页面');
    assert.match(sitemap, /https:\/\/mfcheer\.github\.io\/diary\//, 'sitemap.xml 必须包含 /diary/ 一级页面');

    const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
    assert.match(css, /\.nav-links\s+a\[aria-current="page"\]/, 'styles.css 必须包含顶栏当前页高亮样式');
    assert.match(css, /a:focus-visible,\s*button:focus-visible\s*\{\s*outline:\s*2px\s+solid\s+var\(--accent\);\s*outline-offset:\s*3px;\s*\}/, '全局焦点样式应使用 var(--accent) 且不强行改写按钮圆角');
    assert.doesNotMatch(css, /\.topbar\s*\{[^}]*(?:^|[;\s])top\s*:/m, '非吸顶顶栏不应残留 top 偏移');

    const notFoundHtml = fs.readFileSync(new URL('../404.html', import.meta.url), 'utf8');
    assert.match(notFoundHtml, /localStorage\.getItem\('theme'\)/, '404.html 必须同步用户手动切换的主题');
    assert.match(notFoundHtml, /\[data-theme="dark"\]/, '404.html 必须支持 data-theme="dark" 样式变量');
    assert.match(notFoundHtml, /:root:not\(\[data-theme="light"\]\)/, '404.html 系统深色媒体查询不应覆盖手动浅色主题');

    const momentsHtml = fs.readFileSync(new URL('../moments/index.html', import.meta.url), 'utf8');
    assert.match(momentsHtml, /<a href="\/moments\/" aria-current="page">说说<\/a>/, '说说专页导航必须高亮当前页');
    const diaryHtml = fs.readFileSync(new URL('../diary/index.html', import.meta.url), 'utf8');
    assert.match(diaryHtml, /<a href="\/diary\/" aria-current="page">手记<\/a>/, '手记专页导航必须高亮当前页');
});

test('「在用」紧随书影音，首页按 3 行网格上限展示（PC/平板 15 项、手机 9 项），专页按设备和软件完整展示', async (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'site-uses-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const home = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const page = fs.readFileSync(new URL('../uses/index.html', import.meta.url), 'utf8');
    const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
    assert.match(home, /\/gallery\/">相册<\/a><\/li>\s*<li><a href="\/uses\/">在用/);
    assert.match(page, /<a href="\/uses\/" aria-current="page">在用/);
    assert.ok(home.indexOf('id="media"') < home.indexOf('id="usesPreview"'));
    assert.match(css, /\.uses-grid-preview\s*\{[\s\S]*?repeat\(5,\s*minmax\(0,\s*1fr\)\)/);
    assert.match(css, /@media\s*\(max-width:\s*600px\)[\s\S]*?\.uses-grid-preview\s*\{[\s\S]*?repeat\(3,\s*minmax\(0,\s*1fr\)\)[\s\S]*?\.uses-grid-preview\s+\.uses-item:nth-child\(n\s*\+\s*10\)\s*\{\s*display:\s*none;/);

    for (const dir of ['data', 'assets/uses', 'uses']) fs.mkdirSync(path.join(root, dir), { recursive: true });
    fs.writeFileSync(path.join(root, 'index.html'), home);
    fs.writeFileSync(path.join(root, 'uses/index.html'), page);
    const items = Array.from({ length: 17 }, (_, i) => ({ name: `条目 ${i + 1}`, image: 'example.webp' }));
    fs.writeFileSync(path.join(root, 'data/uses.json'), JSON.stringify({ hardware: items.slice(0, 10), software: items.slice(10) }));
    fs.writeFileSync(path.join(root, 'assets/uses/example.webp'), 'fixture');

    await syncUses(root);
    const read = file => fs.readFileSync(path.join(root, file), 'utf8');
    const renderedHome = read('index.html');
    const renderedPage = read('uses/index.html');
    assert.equal((renderedHome.match(/class="uses-item /g) || []).length, 15);
    assert.doesNotMatch(renderedHome, /条目 16/);
    assert.equal((renderedPage.match(/class="uses-item /g) || []).length, 17);
    assert.match(renderedPage, /id="usesSoftware">[\s\S]*条目 17/);
    await syncUses(root);
    assert.equal(read('index.html'), renderedHome);
    assert.equal(read('uses/index.html'), renderedPage);
});

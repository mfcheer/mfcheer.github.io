import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    VERSIONED_ASSETS,
    applyVersions,
    assetVersion,
    cacheVersion,
    collectVersions,
    syncAssetVersions
} from '../scripts/lib/asset-versions.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeFixture(overrides = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mfcheer-versions-'));
    const assets = { 'styles.css': 'a{}', 'script.js': 'var a=1;', 'gallery.js': 'var b=2;', 'avatar.jpg': 'jpg' };
    for (const [name, content] of Object.entries({ ...assets, ...overrides })) {
        fs.writeFileSync(path.join(dir, name), content);
    }
    fs.writeFileSync(path.join(dir, 'index.html'), [
        '<link rel="stylesheet" href="styles.css?v=1.0.0">',
        '<script defer src="script.js?v=1.0.0"></script>'
    ].join('\n'));
    fs.mkdirSync(path.join(dir, 'moments'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'gallery'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'moments', 'index.html'), '<link rel="stylesheet" href="/styles.css?v=1.0.0">');
    fs.writeFileSync(path.join(dir, 'gallery', 'index.html'), [
        '<link rel="stylesheet" href="/styles.css?v=1.0.0">',
        '<script src="/script.js?v=1.0.0"></script>',
        '<script src="/gallery.js?v=1.0.0"></script>'
    ].join('\n'));
    // 生成好的文章页也要跟着改引用（不重建内容）。
    fs.mkdirSync(path.join(dir, 'blog', 'hello'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'blog', 'index.html'), '<link rel="stylesheet" href="/styles.css?v=1.0.0">');
    fs.writeFileSync(path.join(dir, 'blog', 'hello', 'index.html'), [
        '<link rel="stylesheet" href="/styles.css?v=1.0.0">',
        '<script src="/script.js?v=1.0.0"></script>'
    ].join('\n'));
    fs.writeFileSync(path.join(dir, 'sw.js'), [
        "const CACHE_VERSION = 'v0.0.0';",
        'const PRECACHE_ASSETS = [',
        "    './styles.css?v=1.0.0',",
        "    './script.js?v=1.0.0',",
        "    './gallery.js?v=1.0.0',",
        "    './avatar.jpg?v=1.0.0',",
        "    './manifest.json',",
        '];'
    ].join('\n'));
    return dir;
}

test('applyVersions 同时替换相对路径与站内绝对路径，不误伤同名后缀', () => {
    const versions = { 'styles.css': 'abc123', 'script.js': 'def456' };
    const input = '<a href="styles.css?v=1.3.112"></a><a href="/styles.css?v=1.0"></a><a href="/myscript.js?v=1"></a>';
    const output = applyVersions(input, versions);
    assert.match(output, /href="styles\.css\?v=abc123"/);
    assert.match(output, /href="\/styles\.css\?v=abc123"/);
    assert.match(output, /href="\/myscript\.js\?v=1"/);
});

test('版本号跟随内容变化，未变的文件保持原值', () => {
    const dir = makeFixture();
    const before = collectVersions(dir);
    fs.writeFileSync(path.join(dir, 'styles.css'), 'a{color:red}');
    const after = collectVersions(dir);
    assert.notEqual(after['styles.css'], before['styles.css']);
    assert.equal(after['script.js'], before['script.js']);
    fs.rmSync(dir, { recursive: true, force: true });
});

test('CACHE_VERSION 只随四个受管资源变化，不随页面内容变化', () => {
    const dir = makeFixture();
    const baseline = cacheVersion(collectVersions(dir));
    fs.writeFileSync(path.join(dir, 'index.html'), '<p>文案改动</p>');
    assert.equal(cacheVersion(collectVersions(dir)), baseline);
    fs.writeFileSync(path.join(dir, 'gallery.js'), 'var b=3;');
    assert.notEqual(cacheVersion(collectVersions(dir)), baseline);
    fs.rmSync(dir, { recursive: true, force: true });
});

test('syncAssetVersions 同步页面与 Service Worker，且幂等', () => {
    const dir = makeFixture();
    const versions = collectVersions(dir);
    const expectedCache = cacheVersion(versions);

    const first = syncAssetVersions(dir);
    assert.deepEqual(first.versions, versions);
    assert.deepEqual(first.changed.sort(), [
        'blog/hello/index.html', 'blog/index.html', 'gallery/index.html', 'index.html', 'moments/index.html', 'sw.js'
    ]);

    for (const file of ['index.html', 'moments/index.html', 'gallery/index.html', 'blog/index.html', 'blog/hello/index.html']) {
        const html = fs.readFileSync(path.join(dir, file), 'utf8');
        for (const asset of VERSIONED_ASSETS) {
            if (!html.includes(asset)) continue;
            assert.ok(html.includes(`${asset}?v=${versions[asset]}`), `${file} 未使用 ${asset} 的正确版本`);
        }
    }
    const sw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
    assert.ok(sw.includes(`const CACHE_VERSION = '${expectedCache}';`));
    for (const asset of VERSIONED_ASSETS) {
        assert.ok(sw.includes(`'./${asset}?v=${versions[asset]}'`), `sw.js 预缓存条目未同步 ${asset}`);
    }

    const second = syncAssetVersions(dir);
    assert.deepEqual(second.changed, [], '内容未变时不应重复写入');
    fs.rmSync(dir, { recursive: true, force: true });
});

test('仓库内所有页面对同一资源使用同一个版本，且与 sw.js 一致', () => {
    // 只校验「页面之间、页面与 SW 之间」是否一致，不校验是否等于当前文件哈希：
    // CI 是先跑测试再构建，构建会自动同步；这里拦的是「只改了一部分」的半同步状态。
    const pages = ['index.html', 'moments/index.html', 'gallery/index.html', 'uses/index.html', 'diary/index.html'];
    const walk = (relative) => {
        for (const entry of fs.readdirSync(path.join(ROOT, relative), { withFileTypes: true })) {
            const next = path.join(relative, entry.name);
            if (entry.isDirectory()) walk(next);
            else if (entry.name.endsWith('.html')) pages.push(next.split(path.sep).join('/'));
        }
    };
    walk('blog');

    const seen = new Map(VERSIONED_ASSETS.map((asset) => [asset, new Set()]));
    for (const page of pages) {
        const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
        for (const asset of VERSIONED_ASSETS) {
            const match = html.match(new RegExp(`${asset.replace(/\./g, '\\.')}\\?v=([^"'\\s>]+)`));
            if (match) seen.get(asset).add(match[1]);
        }
    }
    const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    for (const asset of VERSIONED_ASSETS) {
        if (seen.get(asset).size === 0) continue;
        assert.equal(seen.get(asset).size, 1, `${asset} 在页面间的版本号不一致：${[...seen.get(asset)].join(', ')}`);
        const [value] = seen.get(asset);
        assert.ok(sw.includes(`${asset}?v=${value}`), `sw.js 的 ${asset} 预缓存版本与页面不一致`);
    }
});

test('CI 回写构建产物时包含所有受管页面与 Service Worker', () => {
    const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/site.yml'), 'utf8');
    const gitAddLine = workflow.split('\n').find((line) => line.includes('git add .build-state.json'));
    assert.ok(gitAddLine, 'site.yml 必须包含产物回写的 git add 命令');
    for (const target of ['index.html', 'diary/index.html', 'moments/index.html', 'gallery/index.html', 'uses/index.html', 'sw.js']) {
        assert.ok(gitAddLine.includes(target), `site.yml 回写 git add 缺少 ${target}`);
    }
});

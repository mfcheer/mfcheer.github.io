import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function extractAddDraftFlagToRaw() {
    const js = fs.readFileSync(path.join(ROOT, 'script.js'), 'utf8');
    const match = js.match(/function addDraftFlagToRaw\(raw\) \{[\s\S]*?\n    \}/);
    assert.ok(match, 'script.js 必须包含 addDraftFlagToRaw 函数');
    return new Function(`return (${match[0]});`)();
}

test('文章下架入口：模板与样式包含下架按钮', () => {
    const postTpl = fs.readFileSync(path.join(ROOT, 'templates/post.html'), 'utf8');
    assert.ok(postTpl.includes('id="postUnpublishBtn"'), 'templates/post.html 必须包含 postUnpublishBtn 下架按钮');
    assert.ok(postTpl.includes('转为草稿并从网站下架'), '下架按钮 title 必须说明软删除语义');

    const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
    assert.ok(css.includes('.post-unpublish-btn'), 'styles.css 必须包含 .post-unpublish-btn 样式');
});

test('script.js 包含下架逻辑与 GitHub Contents 提交闭环', () => {
    const js = fs.readFileSync(path.join(ROOT, 'script.js'), 'utf8');
    assert.ok(js.includes('unpublishPost'), 'script.js 必须包含 unpublishPost 函数');
    assert.ok(js.includes('addDraftFlagToRaw'), 'script.js 必须包含 draft 标记插入函数');
    assert.ok(js.includes("draft: true\\n"), 'script.js 必须插入 draft: true 标记');
    assert.ok(js.includes('chore(post): unpublish'), '下架提交必须有可追溯的 commit message');
    assert.ok(js.includes("openSiteAuthModal(\"post\")"), '未登录时必须走登录弹层');
    assert.ok(js.includes("window.confirm(`确定下架《${postTitle}》？"), '下架前必须二次确认');
    assert.ok(js.includes("window.location.href = '/blog/'"), '下架成功后必须离开即将被清理的文章页');
});

test('addDraftFlagToRaw：常规 front matter 插入 draft: true', () => {
    const fn = extractAddDraftFlagToRaw();
    const raw = '---\ntitle: "测试"\ndate: "2026-12-07"\n---\n\n正文内容';
    const result = fn(raw);
    assert.ok(result.startsWith('---\ndraft: true\ntitle:'), 'draft: true 必须插在 front matter 首行后');
    assert.ok(result.includes('正文内容'), '正文必须原样保留');
    assert.ok(!result.split('---')[1].includes('draft: true\ndraft: true'), '不得重复插入');
});

test('addDraftFlagToRaw：已是草稿时返回 null（幂等保护）', () => {
    const fn = extractAddDraftFlagToRaw();
    const raw = '---\ntitle: "测试"\ndraft: true\n---\n\n正文';
    assert.equal(fn(raw), null, '已含 draft: true 时不得重复插入，应返回 null');
});

test('addDraftFlagToRaw：无 front matter 时包裹新 front matter', () => {
    const fn = extractAddDraftFlagToRaw();
    const raw = '# 纯标题\n\n正文';
    const result = fn(raw);
    assert.ok(result.startsWith('---\ndraft: true\n---\n\n'), '无 front matter 时必须生成仅含 draft 的新 front matter');
    assert.ok(result.endsWith('# 纯标题\n\n正文'), '原文必须原样保留');
});

test('构建脚本尊重 draft 标记（现有机制不被破坏）', () => {
    const buildPosts = fs.readFileSync(path.join(ROOT, 'scripts/build-posts.mjs'), 'utf8');
    assert.ok(buildPosts.includes('data.draft'), 'build-posts.mjs 必须跳过 draft 文章');
});

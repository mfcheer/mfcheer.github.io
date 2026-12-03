import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseMomentContent as parsePublishedMoment } from '../scripts/sync-moments.mjs';

const source = readFileSync(new URL('../script.js', import.meta.url), 'utf8');
const section = (start, end) => source.slice(source.indexOf(start), source.indexOf(end));
const { buildMomentEditBody, readEditableMoment, validateMomentEditIssue } = new Function(
    section('function parseMomentContent(', 'function normalizeMomentItem(') +
    section('function validateMomentEditIssue(', 'function openMomentTextEditor(') +
    'return { buildMomentEditBody, readEditableMoment, validateMomentEditIssue }'
)();

test('editing the text preserves older photo references and both location formats through publishing', () => {
    const images = [
        '<img width="430" src="assets/moments/a.jpg" alt="第一张">',
        '![第二张](https://example.com/b.jpg)',
        'https://github.com/user-attachments/assets/1234-abcd'
    ];
    for (const location of ['<!-- location: 阿那亚 -->', '### 所在地点\n\n阿那亚']) {
        const title = '✨ 说说 · 2026/12/03 08:00';
        const body = ['### 想说的话', '旧正文', ...images, location].join('\n\n');
        const original = parsePublishedMoment(body, title);
        const updated = buildMomentEditBody('新正文\n\nhttps://youtu.be/jFok0rS72TU', { title, body });
        for (const reference of [...images, location]) assert.ok(updated.includes(reference));
        assert.deepEqual(parsePublishedMoment(updated, title), {
            ...original, text: '新正文\n\nhttps://youtu.be/jFok0rS72TU'
        });
    }
});

test('photo-only edits are valid and the editor also reads legacy title-only entries', () => {
    const body = '<img src="assets/moments/a.jpg" alt="照片">';
    assert.equal(buildMomentEditBody('   ', { title: '旧标题', body: `旧正文\n\n${body}` }), body);
    assert.equal(readEditableMoment({ title: '旧标题', body: null }).text, '旧标题');
    assert.throws(() => buildMomentEditBody(' ', { body: '旧正文' }), /请输入说说正文/);
    assert.throws(() => buildMomentEditBody('<!-- location: 北京 -->', { body }), /只能编辑文字/);
    assert.throws(() => buildMomentEditBody('![新增](assets/moments/b.jpg)', { body }), /只能编辑文字/);
});

test('only the requested open issue owned by the blogger is editable', () => {
    const issue = { number: 42, state: 'open', user: { login: 'mfcheer' }, labels: [{ name: 'moment' }] };
    assert.equal(validateMomentEditIssue(issue, 42), issue);
    for (const change of [{ number: 43 }, { state: 'closed' }, { user: { login: 'visitor' } }, { labels: [] }, { pull_request: {} }]) {
        assert.throws(() => validateMomentEditIssue({ ...issue, ...change }, 42), /已不可编辑/);
    }
});

test('the editor keeps the input on failure and refuses to overwrite a concurrent edit', async () => {
    const issue = {
        number: 42, state: 'open', user: { login: 'mfcheer' }, labels: [{ name: 'moment' }],
        title: '旧标题', body: '旧正文\n\n![照片](assets/moments/a.jpg)', updated_at: '2026-12-03T01:00:00Z'
    };
    let latest = issue;
    let failSave = true;
    const writes = [];
    const edits = [];
    const input = { focus() {}, addEventListener() {} };
    const form = {}, status = {}, cancel = {}, submit = {};
    const nodes = { form, textarea: input, '[role="status"]': status, '[type="button"]': cancel, '[type="submit"]': submit };
    const dialog = {
        setAttribute() {}, addEventListener() {}, showModal() { this.open = true; },
        close() { this.open = false; }, querySelector: selector => nodes[selector]
    };
    const open = new Function('env', `
        const { document, fetch, rememberMomentTextEdit } = env;
        const isSiteOwner = () => true, siteDeleteBusy = false, siteEditors = new Set();
        const getMomentAuth = () => ({token: 'test-only'});
        const setEditorBusy = (editor, card, busy) => { editor.busy = busy; };
        const applyMomentTextEdits = items => items;
        const writeMomentsCache = () => {}, showMomentToast = () => {};
        let momentsAll = [{ issueNumber: 42 }];
        ${section('function parseMomentContent(', 'function normalizeMomentItem(')}
        ${section('async function requestMomentEdit(', 'function createMomentModal(')}
        return openMomentTextEditor;
    `)({
        document: { getElementById: () => null, createElement: () => dialog, body: { append() {} } },
        rememberMomentTextEdit: (...edit) => edits.push(edit),
        fetch: async (url, options) => {
            if (url.endsWith('/user')) return { ok: true, json: async () => issue.user };
            if (options.method !== 'PATCH') return { ok: true, json: async () => latest };
            const payload = JSON.parse(options.body);
            writes.push(payload);
            if (failSave) return { ok: false, status: 500 };
            latest = { ...latest, ...payload, updated_at: '2026-12-03T02:00:00Z' };
            return { ok: true, json: async () => latest };
        }
    });
    open(42, {}, () => {});
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(input.value, '旧正文');
    input.value = '我的修改';
    const save = () => form.onsubmit({ preventDefault() {} });
    await save();
    assert.equal(input.value, '我的修改');
    assert.equal(dialog.open, true);
    assert.match(status.textContent, /500/);
    assert.deepEqual(writes, [{ body: '我的修改\n\n![照片](assets/moments/a.jpg)' }]);
    latest = { ...issue, body: issue.body.replace('旧正文', '别处的修改') };
    await save();
    assert.match(status.textContent, /已有新版/);
    assert.equal(writes.length, 1);
    assert.equal(edits.length, 0);
    latest = issue;
    failSave = false;
    await save();
    assert.equal(dialog.open, false);
    assert.deepEqual(edits, [[42, '我的修改', '2026-12-03T02:00:00Z']]);
});

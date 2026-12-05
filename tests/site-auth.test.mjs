import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const script = readFileSync(new URL('../script.js', import.meta.url), 'utf8');
const oauthStart = script.slice(script.indexOf('const SITE_OAUTH_REQUEST_KEY'), script.indexOf('const MOMENT_AUTH_TOKEN_KEY'));
const oauthCallback = script.slice(script.indexOf('async function resumeSiteAuth'), script.indexOf('function initSiteAuth()'));
const footerGesture = script.slice(script.indexOf('function initFooterAuthGesture'), script.indexOf('function createMomentModal'));

function oauthHarness(shared = new Map()) {
    const storage = new Map();
    const actions = [];
    const requests = [];
    const origin = 'https://example.test';
    let url = new URL(origin);
    let owner = false;
    const location = {
        get href() { return url.href; },
        set href(value) { url = new URL(value, url); },
        get origin() { return url.origin; },
        get pathname() { return url.pathname; },
        get search() { return url.search; },
        get hash() { return url.hash; },
        replace(value) { url = new URL(value, url); actions.push('redirect'); }
    };
    const context = vm.createContext({
        URL, URLSearchParams, TypeError, siteAuthInProgress: false, crypto: { randomUUID: () => 'test-state' },
        sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
        localStorage: { getItem: key => shared.get(key), setItem: (key, value) => shared.set(key, value), removeItem: key => shared.delete(key) },
        window: {
            location,
            history: { replaceState: (_, __, value) => { location.href = value; } },
            renderGalleryUploadModal: () => actions.push('gallery'),
            openPostEditorDrawer: () => actions.push('post')
        },
        getOAuthConfig: () => ({ clientId: 'test-client', proxy: 'https://proxy.test/' }),
        fetch: async endpoint => {
            requests.push(endpoint);
            return { ok: true, json: async () => endpoint.includes('proxy.test') ? { access_token: 'mock-token' } : { login: 'mfcheer' } };
        },
        isSiteOwner: () => owner,
        setMomentAuth: () => { owner = true; return true; },
        openMomentModal: () => actions.push('moment'),
        openSiteAuthModal: (intent, error) => actions.push([intent, error]),
        showMomentToast: message => actions.push(message)
    });
    vm.runInContext(oauthStart + oauthCallback, context);
    return { context, location, origin, actions, requests };
}

test('页脚登录返回原地址，只提示登录成功', async () => {
    for (const path of ['/', '/?tab=blog#section', '/#section', '/blog/', '/blog/example/?ref=home#heading', '/gallery/']) {
        const { context, location, origin, actions } = oauthHarness();
        location.href = origin + path;
        context.startSiteOAuth('site');
        const state = new URL(location.href).searchParams.get('state');
        location.href = origin + '/?code=mock&state=' + state;
        await context.checkOAuthCallback();
        await context.checkOAuthCallback();
        assert.equal(location.href, origin + path);
        assert.deepEqual(actions.filter(action => action !== 'redirect'), ['欢迎回来，博主 mfcheer']);
        assert.equal(context.isSiteOwner(), true);
    }
});

test('从文章编辑、说说发布或相册上传发起登录，会恢复对应操作一次', async () => {
    for (const [intent, path] of [['post', '/blog/example/'], ['moment', '/'], ['moment', '/moments/'], ['gallery', '/gallery/']]) {
        const { context, location, origin, actions } = oauthHarness();
        location.href = origin + path;
        context.startSiteOAuth(intent);
        location.href = origin + '/?code=mock&state=test-state';
        await context.checkOAuthCallback();
        await context.checkOAuthCallback();
        await context.checkOAuthCallback();
        assert.equal(location.href, origin + path);
        assert.deepEqual(actions.filter(action => ['post', 'moment', 'gallery'].includes(action)), [intent]);
    }
});

test('拒绝不匹配的 OAuth state，取消授权后回到原页面重试', async () => {
    const { context, location, origin, actions, requests } = oauthHarness();
    location.href = origin + '/blog/example/';
    context.startSiteOAuth('site');
    location.href = origin + '/?code=mock&state=wrong';
    await context.checkOAuthCallback();
    assert.equal(requests.length, 0);
    assert.equal(location.href, origin + '/');
    assert.deepEqual(actions, [['site', 'GitHub 登录状态已丢失或过期，请在当前浏览器重新登录']]);
    actions.length = 0;
    location.href = origin + '/?error=access_denied&state=test-state';
    await context.checkOAuthCallback();
    await context.checkOAuthCallback();
    assert.equal(location.href, origin + '/blog/example/');
    assert.deepEqual(actions, ['redirect', ['site', '已取消 GitHub 授权']]);
    assert.equal(context.isSiteOwner(), false);
});

test('授权回到新标签页时，用短期的同源状态恢复原编辑入口', async () => {
    const shared = new Map();
    const source = oauthHarness(shared);
    source.location.href = source.origin + '/moments/?tag=旅行';
    source.context.startSiteOAuth('moment');

    const callback = oauthHarness(shared);
    callback.location.href = callback.origin + '/?code=mock&state=test-state';
    await callback.context.checkOAuthCallback();
    await callback.context.checkOAuthCallback();
    assert.equal(callback.location.href, callback.origin + '/moments/?tag=%E6%97%85%E8%A1%8C');
    assert.deepEqual(callback.actions, ['redirect', 'moment', '登录成功，已恢复说说草稿']);
    assert.equal(callback.requests.length, 2);
    assert.equal(shared.size, 0);
});

test('过期的同源登录状态不会被换成 Token', async () => {
    const shared = new Map([['mfcheer_site_oauth_request', JSON.stringify({
        state: 'old-state', intent: 'site', returnTo: '/', expiresAt: Date.now() - 1000
    })]]);
    const { context, location, origin, requests, actions } = oauthHarness(shared);
    location.href = origin + '/?code=mock&state=old-state';
    await context.checkOAuthCallback();
    assert.equal(requests.length, 0);
    assert.equal(shared.size, 0);
    assert.deepEqual(actions, [['site', 'GitHub 登录状态已丢失或过期，请在当前浏览器重新登录']]);
});

test('授权代理无法连接时回到原页面显示重试提示', async () => {
    const { context, location, origin, actions } = oauthHarness();
    context.fetch = async () => { throw new TypeError('Failed to fetch'); };
    location.href = origin + '/gallery/';
    context.startSiteOAuth('gallery');
    location.href = origin + '/?code=mock&state=test-state';
    await context.checkOAuthCallback();
    await context.checkOAuthCallback();
    assert.equal(location.href, origin + '/gallery/');
    assert.deepEqual(actions, ['redirect', ['gallery', '无法连接 GitHub 或授权代理，请检查网络后重试']]);
});

test('只在同一秒内连点三次坐标时打开认证弹窗', () => {
    const coordinates = "39°54'N 116°23'E";
    const target = { append(node) { this.textContent = node.textContent; } };
    const text = {
        nodeType: 3, textContent: ' mfcheer · ' + coordinates,
        get length() { return this.textContent.length; },
        splitText(offset) {
            const tail = this.textContent.slice(offset);
            this.textContent = this.textContent.slice(0, offset);
            return { textContent: tail, replaceWith(node) { assert.equal(node, target); } };
        }
    };
    let onClick;
    let opened = 0;
    vm.runInNewContext(footerGesture + 'initFooterAuthGesture();', {
        Node: { TEXT_NODE: 3 },
        document: {
            querySelector: () => ({ querySelector: () => ({ parentElement: { lastChild: text } }) }),
            createElement: () => target,
            addEventListener: (_, handler) => { onClick = handler; }
        },
        openSiteAuthModal: () => { opened++; }
    });
    const click = (timeStamp, element = target) => onClick({ timeStamp, target: element });
    assert.equal(target.textContent, coordinates);
    click(0);
    click(300);
    click(1001);
    click(1200, {});
    click(1300);
    click(1400);
    assert.equal(opened, 0);
    click(1500);
    click(1600);
    assert.equal(opened, 1);
});

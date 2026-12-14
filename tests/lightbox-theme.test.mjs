import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const scriptSource = readFileSync(new URL('../script.js', import.meta.url), 'utf8');

test('主题切换具备平滑过渡机制，采用纯 CSS 柔和全局渐变与双态 SVG 图标', () => {
    let themeSet = null;
    let stored = {};
    const rootClasses = new Set();
    const btn = {
        innerHTML: '',
        attributes: {},
        querySelector(sel) {
            if (sel === '.theme-icon-sun') return this.innerHTML.includes('theme-icon-sun') ? {} : null;
            if (sel === '.theme-icon-moon') return this.innerHTML.includes('theme-icon-moon') ? {} : null;
            return null;
        },
        setAttribute(k, v) { this.attributes[k] = v; },
        addEventListener(ev, fn) { this._handler = fn; }
    };
    const htmlEl = {
        setAttribute(k, v) { if (k === 'data-theme') themeSet = v; },
        classList: {
            add(c) { rootClasses.add(c); },
            remove(c) { rootClasses.delete(c); }
        }
    };

    const sandbox = {
        document: {
            documentElement: htmlEl,
            getElementById(id) { if (id === 'themeToggle') return btn; return null; },
            addEventListener() {},
            querySelector() { return null; }
        },
        localStorage: {
            getItem(k) { return stored[k] || null; },
            setItem(k, v) { stored[k] = v; }
        },
        window: {
            matchMedia: () => ({ matches: false, addEventListener() {} })
        },
        clearTimeout,
        setTimeout,
        console
    };

    const ctx = vm.createContext(sandbox);
    const themeSnippet = scriptSource.slice(
        scriptSource.indexOf('// Theme Management'),
        scriptSource.indexOf('// Live Beijing Time')
    );
    vm.runInContext(themeSnippet, ctx);

    assert.equal(themeSet, 'light', '初始默认为浅色模式');
    assert.match(btn.innerHTML, /class="theme-icon theme-icon-sun"/, '自动补齐太阳 SVG 图标');
    assert.match(btn.innerHTML, /class="theme-icon theme-icon-moon"/, '自动补齐月亮 SVG 图标');
    assert.equal(btn.attributes['data-theme-icon'], 'moon');
    assert.equal(btn.attributes['aria-pressed'], 'false');

    // 点击切换为深色模式，使用纯 CSS 平滑过渡
    btn._handler();
    assert.equal(themeSet, 'dark', '切换为深色');
    assert.equal(stored.theme, 'dark');
    assert.equal(btn.attributes['data-theme-icon'], 'sun');
    assert.equal(btn.attributes['aria-pressed'], 'true');
    assert.ok(rootClasses.has('theme-transitioning'), '切换时打上 theme-transitioning 过渡类');

    // 再次点击切回浅色模式
    btn._handler();
    assert.equal(themeSet, 'light', '再次点击切回浅色');
    assert.equal(stored.theme, 'light');
    assert.equal(btn.attributes['data-theme-icon'], 'moon');
    assert.equal(btn.attributes['aria-pressed'], 'false');
    assert.ok(rootClasses.has('theme-transitioning'), '再次切换保持 theme-transitioning 过渡类');
});

test('相册移动端手势：支持横滑切图、下拉关闭与弹回', () => {
    let closed = false;
    let photoIndex = 0;
    const listeners = {};
    const imgStyle = {};
    const boxStyle = {};
    const img = {
        style: imgStyle,
        onload: null, onerror: null, alt: '', src: '', hidden: false,
        removeAttribute() {}
    };
    const statusBtn = { textContent: '' };
    const counterEl = { textContent: '' };
    const deleteBtn = { hidden: true };
    const closeBtn = { onclick: null };
    const prevBtn = { onclick: null };
    const nextBtn = { onclick: null };
    const box = {
        classList: {
            _classes: new Set(['post-lightbox', 'is-open']),
            add(c) { this._classes.add(c); },
            remove(c) { this._classes.delete(c); if (c === 'is-open') closed = true; },
            contains(c) { return this._classes.has(c); },
            toggle(c, v) { if (v) this.add(c); else this.remove(c); }
        },
        style: boxStyle,
        setAttribute() {}, appendChild() {}, addEventListener(name, fn) { listeners[name] = fn; },
        querySelector(sel) {
            if (sel === 'img') return img;
            if (sel === '.post-lightbox-caption') return { textContent: '' };
            if (sel === '.post-lightbox-close') return closeBtn;
            if (sel === '.site-photo-prev') return prevBtn;
            if (sel === '.site-photo-next') return nextBtn;
            if (sel === '.site-photo-status') return statusBtn;
            if (sel === '.site-photo-counter') return counterEl;
            if (sel === '.site-photo-delete') return deleteBtn;
            return null;
        },
        querySelectorAll(sel) {
            if (sel === '.site-photo-nav') return [prevBtn, nextBtn];
            return [];
        }
    };

    const sandbox = {
        siteLightbox: null,
        siteLightboxImg: img,
        siteLightboxCaption: { textContent: '' },
        sitePhotos: [{ src: '/p1.jpg' }, { src: '/p2.jpg' }],
        sitePhotoIndex: 0,
        siteImageRequest: 0,
        siteLastActiveElement: null,
        siteDeleteBusy: false,
        isSiteOwner: () => false,
        deleteSiteContent() {},
        document: {
            body: { classList: { add() {}, remove() {} }, appendChild() {} },
            createElement: () => box,
            activeElement: null
        },
        window: { addEventListener() {} },
        Date, Math, clearTimeout, setTimeout, Image: class { constructor() {} }
    };

    const ctx = vm.createContext(sandbox);
    const lightboxSnippet = scriptSource.slice(
        scriptSource.indexOf('function resetLightboxTransform'),
        scriptSource.indexOf('function openSitePhotos')
    );
    vm.runInContext(lightboxSnippet, ctx);

    // 1. 初始化并绑定手势
    vm.runInContext('createLightbox();', ctx);
    assert.ok(listeners.touchstart && listeners.touchmove && listeners.touchend, '注册了完整的 touch 事件');

    // 2. 模拟向左横滑切换至下一张
    listeners.touchstart({ touches: [{ clientX: 250, clientY: 100 }], target: box });
    listeners.touchmove({ touches: [{ clientX: 150, clientY: 100 }], cancelable: true, preventDefault() {} });
    listeners.touchend({ changedTouches: [{ clientX: 150, clientY: 100 }] });
    assert.equal(vm.runInContext('sitePhotoIndex', ctx), 1, '横滑成功切换至下一张照片');

    // 3. 模拟下拉手势关闭灯箱
    listeners.touchstart({ touches: [{ clientX: 100, clientY: 100 }], target: box });
    listeners.touchmove({ touches: [{ clientX: 105, clientY: 220 }], cancelable: true, preventDefault() {} });
    listeners.touchend({ changedTouches: [{ clientX: 105, clientY: 220 }] });
    assert.equal(closed, true, '下拉手势超过阈值触发关闭灯箱');

    // 4. 重置并测试未达阈值弹回
    closed = false;
    box.classList.add('is-open');
    listeners.touchstart({ touches: [{ clientX: 100, clientY: 100 }], target: box });
    listeners.touchmove({ touches: [{ clientX: 102, clientY: 120 }], cancelable: true, preventDefault() {} });
    listeners.touchend({ changedTouches: [{ clientX: 102, clientY: 120 }] });
    assert.equal(closed, false, '未达下拉阈值不误关闭');
    assert.equal(img.style.transform, '', '未达阈值弹回并清除 transform');
});

test("相册灯箱交互：上滑手势展开参数抽屉与底部文本点击触达", () => {
    const listeners = {};
    const imgStyle = {};
    const boxStyle = {};
    const img = { style: imgStyle, onload: null, onerror: null, alt: "", src: "", hidden: false, removeAttribute() {} };
    const closeBtn = { onclick: null };
    const prevBtn = { onclick: null };
    const nextBtn = { onclick: null };
    const statusBtn = { textContent: "" };
    const counterEl = { textContent: "" };
    const deleteBtn = { hidden: true };
    const infoCard = {
        hidden: true,
        style: {},
        innerHTML: "",
        addEventListener() {},
        querySelector() { return null; }
    };
    const captionEl = {
        textContent: "洱海 · 2026-11-10",
        title: "",
        attributes: {},
        setAttribute(k, v) { this.attributes[k] = v; },
        removeAttribute(k) { delete this.attributes[k]; }
    };
    const box = {
        classList: {
            _classes: new Set(["post-lightbox", "is-open"]),
            add(c) { this._classes.add(c); },
            remove(c) { this._classes.delete(c); },
            contains(c) { return this._classes.has(c); },
            toggle(c, v) { if (v) this.add(c); else this.remove(c); }
        },
        style: boxStyle,
        setAttribute() {}, appendChild() {}, addEventListener(name, fn) { listeners[name] = fn; },
        querySelector(sel) {
            if (sel === "img") return img;
            if (sel === ".post-lightbox-caption") return captionEl;
            if (sel === ".post-lightbox-close") return closeBtn;
            if (sel === ".site-photo-prev") return prevBtn;
            if (sel === ".site-photo-next") return nextBtn;
            if (sel === ".site-photo-status") return statusBtn;
            if (sel === ".site-photo-counter") return counterEl;
            if (sel === ".site-photo-delete") return deleteBtn;
            if (sel === ".site-photo-info-card") return infoCard;
            return null;
        },
        querySelectorAll() { return []; }
    };

    const sandbox = {
        siteLightbox: null,
        siteLightboxImg: img,
        siteLightboxCaption: captionEl,
        sitePhotos: [{ src: "/p1.jpg", caption: "洱海", exif: { camera: "Sony A7M4" } }],
        sitePhotoIndex: 0,
        siteImageRequest: 0,
        siteLastActiveElement: null,
        siteDeleteBusy: false,
        isSiteOwner: () => false,
        deleteSiteContent() {},
        document: {
            body: { classList: { add() {}, remove() {} }, appendChild() {} },
            createElement: () => box,
            activeElement: null
        },
        window: { addEventListener() {} },
        Date, Math, clearTimeout, setTimeout, Image: class { constructor() {} }
    };

    const ctx = vm.createContext(sandbox);
    const lightboxSnippet = scriptSource.slice(
        scriptSource.indexOf("function resetLightboxTransform"),
        scriptSource.indexOf("function openSitePhotos")
    );
    vm.runInContext(lightboxSnippet, ctx);
    vm.runInContext("createLightbox();", ctx);

    // 1. 验证点击底部说明文本可切换参数抽屉
    assert.equal(infoCard.hidden, true, "初始时参数面板处于收起状态");
    assert.equal(typeof captionEl.onclick, "function", "底部说明文本已绑定点击事件");
    captionEl.onclick({ stopPropagation() {} });
    assert.equal(infoCard.hidden, false, "点击说明文本后参数面板展开");
    captionEl.onclick({ stopPropagation() {} });
    assert.equal(infoCard.hidden, true, "再次点击说明文本后参数面板收起");

    // 2. 模拟手指在屏幕上滑手势展开抽屉
    listeners.touchstart({ touches: [{ clientX: 100, clientY: 200 }], target: box });
    listeners.touchmove({ touches: [{ clientX: 102, clientY: 100 }], cancelable: true, preventDefault() {} });
    listeners.touchend({ changedTouches: [{ clientX: 102, clientY: 100 }] });
    assert.equal(infoCard.hidden, false, "手指轻度垂直上滑成功拉起参数面板");
});

test("灯箱照片交互：支持双指捏合缩放（Pinch-to-zoom）、放大单指平移与双击快速缩放", () => {
    const listeners = {};
    const imgStyle = {};
    const boxStyle = {};
    const img = {
        style: imgStyle,
        classList: {
            _classes: new Set(),
            add(c) { this._classes.add(c); },
            remove(c) { this._classes.delete(c); },
            contains(c) { return this._classes.has(c); },
            toggle(c, v) { if (v) this.add(c); else this.remove(c); }
        },
        onload: null, onerror: null, alt: "", src: "", hidden: false, removeAttribute() {}
    };
    const box = {
        classList: {
            _classes: new Set(["post-lightbox", "is-open"]),
            add(c) { this._classes.add(c); },
            remove(c) { this._classes.delete(c); },
            contains(c) { return this._classes.has(c); },
            toggle(c, v) { if (v) this.add(c); else this.remove(c); }
        },
        style: boxStyle,
        setAttribute() {}, appendChild() {}, addEventListener(name, fn) { listeners[name] = fn; },
        querySelector(sel) {
            if (sel === "img") return img;
            if (sel === ".post-lightbox-caption") return { textContent: "" };
            if (sel === ".post-lightbox-close") return { onclick: null };
            if (sel === ".site-photo-prev") return { onclick: null };
            if (sel === ".site-photo-next") return { onclick: null };
            if (sel === ".site-photo-status") return { textContent: "" };
            if (sel === ".site-photo-counter") return { textContent: "" };
            if (sel === ".site-photo-delete") return { hidden: true };
            if (sel === ".site-photo-info-card") return { hidden: true };
            return null;
        },
        querySelectorAll() { return []; }
    };

    const sandbox = {
        siteLightbox: null,
        siteLightboxImg: img,
        siteLightboxCaption: { textContent: "" },
        sitePhotos: [{ src: "/p1.jpg" }, { src: "/p2.jpg" }],
        sitePhotoIndex: 0,
        siteImageRequest: 0,
        siteLastActiveElement: null,
        siteDeleteBusy: false,
        isSiteOwner: () => false,
        deleteSiteContent() {},
        document: {
            body: { classList: { add() {}, remove() {} }, appendChild() {} },
            createElement: () => box,
            activeElement: null
        },
        window: { addEventListener() {}, innerWidth: 1000, innerHeight: 800 },
        Date, Math, clearTimeout, setTimeout, Image: class { constructor() {} }
    };

    const ctx = vm.createContext(sandbox);
    const lightboxSnippet = scriptSource.slice(
        scriptSource.indexOf("function resetLightboxTransform"),
        scriptSource.indexOf("function openSitePhotos")
    );
    vm.runInContext(lightboxSnippet, ctx);
    vm.runInContext("createLightbox();", ctx);

    // 1. 模拟双指触控捏合缩放（Pinch-to-zoom）
    listeners.touchstart({ touches: [{ clientX: 100, clientY: 100 }, { clientX: 200, clientY: 100 }], target: box });
    listeners.touchmove({ touches: [{ clientX: 50, clientY: 100 }, { clientX: 250, clientY: 100 }], cancelable: true, preventDefault() {} });
    assert.ok(img.style.transform.includes("scale("), "双指捏合移动触发缩放变换");
    assert.ok(img.classList.contains("is-zoomed"), "放大后包含 is-zoomed 类");

    // 2. 双指松手后维持放大状态
    listeners.touchend({ touches: [] });
    assert.ok(img.style.transform.includes("scale(2"), "松手后稳定在放大倍率");
    assert.ok(img.classList.contains("is-zoomed"), "松手后依然保持 is-zoomed");

    // 3. 放大状态下单指拖拽平移照片细节 (Pan)
    listeners.touchstart({ touches: [{ clientX: 200, clientY: 200 }], target: box });
    listeners.touchmove({ touches: [{ clientX: 230, clientY: 220 }], cancelable: true, preventDefault() {} });
    listeners.touchend({ changedTouches: [{ clientX: 230, clientY: 220 }], touches: [] });
    assert.ok(img.style.transform.includes("translate3d("), "放大状态下单指拖拽平移图片");

    // 4. 重置为 1x
    vm.runInContext("resetLightboxTransform();", ctx);
    assert.equal(img.style.transform, "", "重置后 transform 清空");
    assert.equal(img.classList.contains("is-zoomed"), false, "重置后清除 is-zoomed");

    // 5. 模拟双击快速放大与还原 (Double-tap to zoom)
    listeners.touchstart({ touches: [{ clientX: 300, clientY: 300 }], target: box });
    listeners.touchend({ changedTouches: [{ clientX: 300, clientY: 300 }], touches: [] });

    listeners.touchstart({ touches: [{ clientX: 302, clientY: 301 }], target: box });
    listeners.touchend({ changedTouches: [{ clientX: 302, clientY: 301 }], touches: [] });

    assert.ok(img.style.transform.includes("scale(2.5"), "双击成功放大至 2.5 倍");
    assert.ok(img.classList.contains("is-zoomed"), "双击放大后打上 is-zoomed 状态");

    // 再次双击还原
    listeners.touchstart({ touches: [{ clientX: 300, clientY: 300 }], target: box });
    listeners.touchend({ changedTouches: [{ clientX: 300, clientY: 300 }], touches: [] });
    listeners.touchstart({ touches: [{ clientX: 302, clientY: 301 }], target: box });
    listeners.touchend({ changedTouches: [{ clientX: 302, clientY: 301 }], touches: [] });

    assert.equal(img.classList.contains("is-zoomed"), false, "再次双击还原清除 is-zoomed");
});

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const html = fs.readFileSync("index.html", "utf8");
const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g));
const trigger = scripts.find(([, source]) => source.includes('getElementById("homeLauncherOverlay")'))?.[1];
assert.ok(trigger, "找到首页实际执行的开场判定");

function simulateTrigger({ type = "navigate", referrer = "", launched = false, reducedMotion = false } = {}) {
    const origin = "https://mfcheer.github.io";
    const overlay = { style: { display: "none" }, remove() { this.removed = true; } };
    const sessionStorage = new Map(launched ? [["mfcheer_home_launched", "1"]] : []);
    vm.runInNewContext(trigger, {
        document: { referrer, getElementById: () => overlay },
        window: { performance: {}, location: { origin, pathname: "/" }, matchMedia: () => ({ matches: reducedMotion }) },
        performance: { getEntriesByType: () => [{ type }] },
        sessionStorage: { getItem: (key) => sessionStorage.get(key), setItem: (key, value) => sessionStorage.set(key, value) },
        URL
    });
    return { visible: !overlay.removed && overlay.style.display === "flex", marked: sessionStorage.has("mfcheer_home_launched") };
}

test("首次进入与刷新都播放，同一会话的普通再访问不播放", () => {
    assert.deepEqual(simulateTrigger(), { visible: true, marked: true });
    assert.equal(simulateTrigger({ referrer: "https://weixin.qq.com/" }).visible, true);
    assert.equal(simulateTrigger({ type: "reload", launched: true }).visible, true);
    assert.equal(simulateTrigger({ launched: true }).visible, false);
});

test("从站内子页返回不播放，但随后刷新照常播放", () => {
    for (const path of ["/moments/", "/gallery/", "/blog/article/"]) {
        const referrer = `https://mfcheer.github.io${path}`;
        assert.deepEqual(simulateTrigger({ referrer }), { visible: false, marked: false });
        assert.equal(simulateTrigger({ type: "reload", referrer, launched: true }).visible, true);
    }
});

test("开启减少动态效果时，首次访问和刷新都直接进入首页", () => {
    assert.deepEqual(simulateTrigger({ reducedMotion: true }), { visible: false, marked: false });
    assert.equal(simulateTrigger({ type: "reload", launched: true, reducedMotion: true }).visible, false);
});

function extractInitHomeLauncher() {
    const js = fs.readFileSync("script.js", "utf8");
    const start = js.indexOf("function initHomeLauncher()");
    assert.ok(start >= 0, "在 script.js 中找到 initHomeLauncher");
    let depth = 0;
    let bodyStart = -1;
    for (let i = start; i < js.length; i += 1) {
        if (js[i] === "{") {
            if (bodyStart === -1) bodyStart = i;
            depth += 1;
        } else if (js[i] === "}") {
            depth -= 1;
            if (bodyStart !== -1 && depth === 0) {
                return js.slice(start, i + 1);
            }
        }
    }
    throw new Error("未能完整解析 initHomeLauncher 函数体");
}

function createLauncherHarness({ dpr = 3, theme = "dark" } = {}) {
    const source = extractInitHomeLauncher();
    let rafId = 0;
    const rafQueue = new Map();
    const cancelledRafs = new Set();
    const windowListeners = new Map();
    const docListeners = new Map();
    const overlayListeners = new Map();
    const timers = new Map();
    let timerId = 0;

    const addListener = (map, type, fn) => {
        if (!map.has(type)) map.set(type, new Set());
        map.get(type).add(fn);
    };
    const removeListener = (map, type, fn) => {
        map.get(type)?.delete(fn);
    };

    const drawStats = {
        clearRect: 0,
        drawImage: 0,
        arc: 0,
        gradients: 0,
        offscreenCanvases: 0,
        setTransformArgs: null
    };

    const makeGradient = () => ({ addColorStop() {} });
    const mainCtx = {
        lineCap: "butt",
        globalAlpha: 1,
        strokeStyle: "",
        fillStyle: "",
        lineWidth: 1,
        setTransform(...args) { drawStats.setTransformArgs = args; },
        clearRect() { drawStats.clearRect += 1; },
        drawImage() { drawStats.drawImage += 1; },
        beginPath() {},
        moveTo() {},
        lineTo() {},
        stroke() {},
        arc() { drawStats.arc += 1; },
        fill() {},
        createLinearGradient() {
            drawStats.gradients += 1;
            return makeGradient();
        }
    };

    const canvas = {
        width: 0,
        height: 0,
        getContext() { return mainCtx; }
    };

    const classes = new Set();
    const overlay = {
        style: { display: "flex" },
        dataset: {},
        removed: false,
        classList: {
            add(cls) { classes.add(cls); },
            contains(cls) { return classes.has(cls); }
        },
        getBoundingClientRect() { return { width: 1200, height: 800 }; },
        querySelector() { return { offsetWidth: 200, offsetHeight: 120 }; },
        addEventListener(type, fn) { addListener(overlayListeners, type, fn); },
        remove() { this.removed = true; }
    };

    const rootEl = {
        dataset: {},
        getAttribute(name) { return name === "data-theme" ? theme : null; }
    };

    const documentMock = {
        hidden: false,
        documentElement: rootEl,
        getElementById(id) {
            if (id === "homeLauncherOverlay") return overlay;
            if (id === "homeLauncherCanvas") return canvas;
            return null;
        },
        createElement(tag) {
            if (tag === "canvas") {
                drawStats.offscreenCanvases += 1;
                return {
                    width: 0,
                    height: 0,
                    getContext() {
                        return {
                            fillStyle: "",
                            createRadialGradient: makeGradient,
                            beginPath() {},
                            arc() {},
                            fill() {}
                        };
                    }
                };
            }
            return {};
        },
        addEventListener(type, fn) { addListener(docListeners, type, fn); },
        removeEventListener(type, fn) { removeListener(docListeners, type, fn); }
    };

    const motionMock = {
        matches: false,
        addEventListener() {},
        removeEventListener() {}
    };

    const context = {
        document: documentMock,
        window: {
            devicePixelRatio: dpr,
            matchMedia: () => motionMock,
            addEventListener(type, fn) { addListener(windowListeners, type, fn); },
            removeEventListener(type, fn) { removeListener(windowListeners, type, fn); }
        },
        performance: { now: () => 0 },
        requestAnimationFrame(cb) {
            const id = ++rafId;
            rafQueue.set(id, cb);
            return id;
        },
        cancelAnimationFrame(id) {
            cancelledRafs.add(id);
            rafQueue.delete(id);
        },
        setTimeout(fn, delay) {
            const id = ++timerId;
            timers.set(id, { fn, delay });
            return id;
        },
        clearTimeout(id) {
            timers.delete(id);
        }
    };

    vm.runInNewContext(`${source}; initHomeLauncher();`, context);

    function stepFrame(now) {
        const next = rafQueue.entries().next();
        if (next.done) return false;
        const [id, cb] = next.value;
        rafQueue.delete(id);
        cb(now);
        return true;
    }

    return {
        overlay,
        canvas,
        rootEl,
        drawStats,
        rafQueue,
        overlayListeners,
        windowListeners,
        docListeners,
        stepFrame
    };
}

test("启动动效限制 DPR 上限至 2x 并使用离屏星尘贴图渲染", () => {
    const h = createLauncherHarness({ dpr: 3, theme: "dark" });
    assert.equal(h.canvas.width, 2400);
    assert.equal(h.canvas.height, 1600);
    assert.deepEqual(h.drawStats.setTransformArgs, [2, 0, 0, 2, 0, 0]);
    assert.equal(h.drawStats.offscreenCanvases, 4, "深色模式应为 4 种粒子色预建离屏贴图");
    assert.equal(h.rootEl.dataset.homeLaunching, "1");

    assert.equal(h.stepFrame(100), true);
    assert.ok(h.drawStats.drawImage > 150, "星尘粒子应走 drawImage 贴图绘制");
    assert.ok(h.drawStats.arc < 20, "首帧不应再对数百星尘粒子逐个执行 arc 光栅化");
});

test("启动动效进入淡出期仍持续平滑动画，淡出完成后再彻底清理", () => {
    const h = createLauncherHarness({ dpr: 2, theme: "light" });

    assert.equal(h.stepFrame(1000), true);
    assert.equal(h.overlay.classList.contains("launch-exit"), false);
    assert.equal(h.overlay.removed, false);

    // 到达 2700ms：触发 launch-exit 淡出，但动画帧继续运行不冻结画面
    assert.equal(h.stepFrame(3700), true);
    assert.equal(h.overlay.classList.contains("launch-exit"), true);
    assert.equal(h.rootEl.dataset.homeLaunching, undefined);
    assert.equal(h.overlay.removed, false);
    assert.equal(h.rafQueue.size, 1, "淡出期间应继续请求下一动画帧");

    // 淡出中途（+150ms）：仍在绘制，尚未移除
    const clearsBefore = h.drawStats.clearRect;
    assert.equal(h.stepFrame(3850), true);
    assert.equal(h.drawStats.clearRect, clearsBefore + 1);
    assert.equal(h.overlay.removed, false);

    // 淡出完成（+300ms）：停止循环并移除 overlay
    assert.equal(h.stepFrame(4000), true);
    assert.equal(h.overlay.removed, true);
    assert.equal(h.rafQueue.size, 0);
});

test("点击蒙层或按 Escape 可立即跳过启动动效并清理状态", () => {
    const h = createLauncherHarness();
    const clickHandlers = [...(h.overlayListeners.get("click") || [])];
    assert.equal(clickHandlers.length, 1);
    clickHandlers[0]();
    assert.equal(h.overlay.removed, true);
    assert.equal(h.rootEl.dataset.homeLaunching, undefined);
    assert.equal(h.rafQueue.size, 0);
});

/**
 * 静态资源版本号（?v=）自动同步。
 *
 * 规则：版本号 = 文件内容的 sha256 前 10 位。
 * 内容变了版本号才变，没变就保持原样，因此构建输出是确定性的。
 *
 * 同步范围：
 * - 源页面：index.html 与各一级目录的列表页（自动发现）
 * - Service Worker：CACHE_VERSION 与 PRECACHE_ASSETS 里带 ?v= 的条目
 * - 文章页：由 scripts/build-posts.mjs 用 {{CSS_VERSION}} / {{JS_VERSION}} 注入
 *
 * 这样页面引用与 SW 预缓存键永远来自同一份计算结果，不会再出现
 * 「页面写 1.3.112、缓存登记 1.3.107」导致的离线无样式问题。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// 参与版本号的资源。顺序固定，CACHE_VERSION 的种子依赖它。
export const VERSIONED_ASSETS = ['styles.css', 'script.js', 'gallery.js', 'avatar.jpg'];

// 固定入口 + 自动发现的列表页（与 build-nav 同样的策略，新增一级目录无需改这里）。
export const VERSIONED_PAGES = ['index.html', 'moments/index.html', 'gallery/index.html'];
const SKIP_DIRS = new Set(['blog', '_site', 'templates', 'scripts', 'tests', 'assets', 'data', 'docs', '_posts', 'node_modules']);

function listSourcePages(root) {
    const pages = new Set(VERSIONED_PAGES);
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        if (!entry.isDirectory() || entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue;
        const page = `${entry.name}/index.html`;
        if (fs.existsSync(path.join(root, page))) pages.add(page);
    }
    return [...pages];
}

/** 已生成的文章页：blog/index.html + blog/<slug>/index.html。 */
function listBlogPages(root) {
    const dir = path.join(root, 'blog');
    if (!fs.existsSync(dir)) return [];
    const pages = [];
    if (fs.existsSync(path.join(dir, 'index.html'))) pages.push('blog/index.html');
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const page = `blog/${entry.name}/index.html`;
        if (fs.existsSync(path.join(root, page))) pages.push(page);
    }
    return pages;
}

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 单个资源的内容版本（稳定、可复现）。 */
export function assetVersion(root, file) {
    return crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex').slice(0, 10);
}

/** 所有受管资源 → 版本号。缺失的文件跳过（构建夹具/局部检出不应因此失败）。 */
export function collectVersions(root) {
    const versions = {};
    for (const file of VERSIONED_ASSETS) {
        if (!fs.existsSync(path.join(root, file))) continue;
        versions[file] = assetVersion(root, file);
    }
    return versions;
}

/** Service Worker 缓存版本：只随四个资源的内容变化，避免无谓的全量重装。 */
export function cacheVersion(versions) {
    const seed = VERSIONED_ASSETS.map((file) => `${file}:${versions[file]}`).join('|');
    return `v${crypto.createHash('sha256').update(seed).digest('hex').slice(0, 10)}`;
}

/**
 * 把文本里所有 `<资源名>?v=任意值` 换成当前版本。
 * 同时支持相对路径（styles.css?v=）与站内绝对路径（/styles.css?v=）。
 */
export function applyVersions(text, versions) {
    let output = text;
    for (const [file, version] of Object.entries(versions)) {
        // 前缀边界：避免 `script.js` 误匹配 `myscript.js`、`gallery.js` 误匹配 `my-gallery.js`。
        const pattern = new RegExp(`(?<![\\w.-])(${escapeRegExp(file)}\\?v=)[^"'\\s>]+`, 'g');
        output = output.replace(pattern, `$1${version}`);
    }
    return output;
}

/**
 * 就地同步全部版本号。返回 { versions, changed }。
 * 幂等：内容未变时第二次调用不会写文件。
 */
export function syncAssetVersions(root = ROOT) {
    const versions = collectVersions(root);
    const changed = [];

    // 文章页是生成物：只换引用，不重建内容，保持「改样式不触发文章重建」的构建语义。
    for (const file of [...listSourcePages(root), ...listBlogPages(root)]) {
        const abs = path.join(root, file);
        if (!fs.existsSync(abs)) continue;
        const original = fs.readFileSync(abs, 'utf8');
        const updated = applyVersions(original, versions);
        if (updated !== original) {
            fs.writeFileSync(abs, updated);
            changed.push(file);
        }
    }

    const swAbs = path.join(root, 'sw.js');
    if (fs.existsSync(swAbs)) {
        const original = fs.readFileSync(swAbs, 'utf8');
        let updated = original.replace(/const CACHE_VERSION = '[^']*';/, `const CACHE_VERSION = '${cacheVersion(versions)}';`);
        updated = applyVersions(updated, versions);
        if (updated !== original) {
            fs.writeFileSync(swAbs, updated);
            changed.push('sw.js');
        }
    }

    return { versions, changed };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const { versions, changed } = syncAssetVersions();
    for (const [file, version] of Object.entries(versions)) console.log(`${file} → ${version}`);
    const blogCount = changed.filter((file) => file.startsWith('blog/')).length;
    const others = changed.filter((file) => !file.startsWith('blog/'));
    const summary = [...others, blogCount ? `blog/*（${blogCount} 个文章页）` : null].filter(Boolean);
    console.log(`已更新：${summary.join(', ') || '无变化'}`);
}

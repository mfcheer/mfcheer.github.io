import fs from 'node:fs/promises';
import path from 'node:path';
import MarkdownIt from 'markdown-it';

const { escapeHtml } = new MarkdownIt().utils;
const groups = ['hardware', 'software'];

async function renderItems(root, data) {
    const lists = {};
    const pageLists = {};
    for (const group of groups) {
        if (!Array.isArray(data[group])) throw new Error(`uses.json 缺少 ${group} 清单`);
        const entries = await Promise.all(data[group].map(async ({ name, image }, index) => {
            if (typeof name !== 'string' || !name.trim() || !/^[a-z0-9-]+\.webp$/.test(image)) {
                throw new Error('在用条目须有名称及本地 WebP 图片');
            }
            const src = `assets/uses/${image}`;
            const stat = await fs.stat(path.join(root, src));
            if (!stat.isFile() || !stat.size) throw new Error(`在用图片为空：${src}`);
            const label = escapeHtml(name.trim());
            const lazy = `<li class="uses-item uses-item--${group}"><img class="uses-image" src="/${src}" alt="" loading="lazy" decoding="async"><span>${label}</span></li>`;
            const eager = group === 'hardware' && index < 8
                ? `<li class="uses-item uses-item--${group}"><img class="uses-image" src="/${src}" alt="" loading="eager" fetchpriority="high" decoding="async"><span>${label}</span></li>`
                : lazy;
            return { lazy, eager };
        }));
        lists[group] = entries.map(e => e.lazy);
        pageLists[group] = entries.map(e => e.eager);
    }
    return { lists, pageLists };
}

function replaceList(html, id, items) {
    const list = new RegExp(`^([ \\t]*)(<ul[^>]* id="${id}">)[\\s\\S]*?(</ul>)`, 'm');
    if (!list.test(html)) throw new Error(`在用页缺少 ${id}`);
    return html.replace(list, (_, indent, start, end) => [
        indent + start,
        ...items.map(item => `${indent}    ${item}`),
        indent + end
    ].join('\n'));
}

export async function syncUses(root) {
    const homepage = path.join(root, 'index.html');
    const home = await fs.readFile(homepage, 'utf8');
    if (!home.includes('id="usesPreview"')) return;

    const data = JSON.parse(await fs.readFile(path.join(root, 'data/uses.json'), 'utf8'));
    const pagePath = path.join(root, 'uses/index.html');
    const page = await fs.readFile(pagePath, 'utf8');
    const { lists, pageLists } = await renderItems(root, data);
    const nextHome = replaceList(home, 'usesPreview', [...lists.hardware, ...lists.software].slice(0, 10));
    const nextPage = replaceList(replaceList(page, 'usesHardware', pageLists.hardware), 'usesSoftware', pageLists.software);
    if (home !== nextHome) await fs.writeFile(homepage, nextHome);
    if (page !== nextPage) await fs.writeFile(pagePath, nextPage);
}

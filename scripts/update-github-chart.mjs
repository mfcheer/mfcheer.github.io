#!/usr/bin/env node
// 定时或在构建期拉取并更新本地 GitHub 活跃贡献热力图 SVG

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fullFile = path.join(root, 'assets', 'github-contributions.svg');
const desktopFile = path.join(root, 'assets', 'github-contributions-32-weeks.svg');
const mobileFile = path.join(root, 'assets', 'github-contributions-16-weeks.svg');
const desktopWeeks = 32;
const mobileWeeks = 16;
const weekSpacing = 12;
const leftMargin = 27;
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const theme = `
    .level-0 { fill: #e7ebf0; }
    .level-1 { fill: #acd9f9; }
    .level-2 { fill: #62b3ed; }
    .level-3 { fill: #267dc5; }
    .level-4 { fill: #12548e; }
    text { fill: #555e6c; font: 10px system-ui, sans-serif; }
    @media (prefers-color-scheme: dark) {
        .level-0 { fill: #262c36; }
        .level-1 { fill: #18446a; }
        .level-2 { fill: #246fa6; }
        .level-3 { fill: #329bd9; }
        .level-4 { fill: #69c8ff; }
        text { fill: #aeb8c7; }
    }`;

export function renderGitHubCharts(source) {
    const weeks = new Map();
    for (const [, tag] of source.matchAll(/<rect\b([^>]+)>/g)) {
        const attributes = new Map([...tag.matchAll(/\b(data-score|data-date|x|y)="([^"]+)"/g)]
            .map(([, key, value]) => [key, value]));
        const date = attributes.get('data-date') ?? '';
        const score = attributes.get('data-score') ?? '';
        if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date) || !/^[0-4]$/.test(score)) continue;
        const x = Number(attributes.get('x'));
        const y = Number(attributes.get('y'));
        if (!Number.isSafeInteger(x) || x < leftMargin || (x - leftMargin) % weekSpacing !== 0 ||
            !Number.isInteger(y) || y < 20 || y > 92 || (y - 20) % weekSpacing !== 0) continue;
        if (!weeks.has(x)) weeks.set(x, new Map());
        weeks.get(x).set(y, { date, score, y });
    }

    const columns = [...weeks].sort(([a], [b]) => a - b).map(([, days]) => [...days.values()]);
    if (columns.length < 52 || columns.length > 54 || columns.flat().length < 365) {
        throw new Error('贡献热力图数据不完整');
    }

    function render(visibleWeeks) {
        const width = leftMargin + visibleWeeks.length * weekSpacing;
        const labels = ['<text x="1" y="40">Mon</text>', '<text x="1" y="64">Wed</text>', '<text x="1" y="88">Fri</text>'];
        const showOpeningMonth = !visibleWeeks.slice(0, 3).flat().some(day => day.date.endsWith('-01'));
        const cells = visibleWeeks.flatMap((days, index) => {
            const x = leftMargin + index * weekSpacing;
            const firstOfMonth = days.find(day => day.date.endsWith('-01'));
            const labelDay = firstOfMonth ?? (index === 0 && showOpeningMonth ? days[0] : null);
            if (labelDay) {
                const month = months[Number(labelDay.date.slice(5, 7)) - 1];
                labels.push(`<text x="${Math.min(x, width - 23)}" y="11">${month}</text>`);
            }
            return days.map(({ date, score, y }) =>
                `<rect class="level-${score}" data-score="${score}" data-date="${date}" x="${x}" y="${y}" width="10" height="10" rx="2"/>`);
        });
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 104" preserveAspectRatio="xMinYMid meet">\n<style>${theme}\n</style>\n${labels.join('\n')}\n${cells.join('\n')}\n</svg>\n`;
    }

    return {
        full: render(columns),
        desktop: render(columns.slice(-desktopWeeks)),
        mobile: render(columns.slice(-mobileWeeks)),
    };
}

export async function updateGitHubChart() {
    try {
        console.log('正在拉取最新 GitHub 贡献热力图...');
        const res = await fetch('https://ghchart.rshah.org/0071e3/mfcheer', { signal: AbortSignal.timeout(15000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const { full, desktop, mobile } = renderGitHubCharts(await res.text());
        await Promise.all([
            fs.writeFile(fullFile, full, 'utf8'),
            fs.writeFile(desktopFile, desktop, 'utf8'),
            fs.writeFile(mobileFile, mobile, 'utf8'),
        ]);
        console.log('GitHub 贡献热力图已更新全量、桌面和手机 SVG');
        return true;
    } catch (err) {
        console.warn('拉取 GitHub 贡献热力图未成功（保留现有本地静态副本）:', err.message);
        return false;
    }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    updateGitHubChart();
}

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRssInterestItems } from '../scripts/sync-douban.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function buildItem(title, link, cdataBody, pubDate) {
    return `<item><title>${title}</title><link>${link}</link>
<description><![CDATA[
    <table><tr>
    <td width="80px"><a href="${link}" title="t">
    <img src="https://img9.doubanio.com/view/photo/s_ratio_poster/public/p1.jpg" alt="t"></a></td>
    <td>${cdataBody}</td></tr></table>
]]></description><pubDate>${pubDate}</pubDate></item>`;
}

test('RSS 解析：想看/在看电影必须被丢弃，只保留看过', () => {
    const rss = [
        buildItem('看过驯龙高手', 'https://movie.douban.com/subject/2353023/', '<p>推荐: 力荐</p>', 'Mon, 06 Dec 2026 08:00:00 GMT'),
        buildItem('想看百年孤独 第一季', 'https://movie.douban.com/subject/30482958/', '', 'Mon, 06 Dec 2026 07:00:00 GMT'),
        buildItem('在看末日地堡', 'https://movie.douban.com/subject/9999999/', '', 'Mon, 06 Dec 2026 06:00:00 GMT')
    ].join('\n');

    const { movies } = parseRssInterestItems(rss);
    assert.equal(movies.length, 1, '只应保留一条「看过」');
    assert.equal(movies[0].title, '驯龙高手');
    assert.equal(movies[0].subjectId, '2353023');
});

test('RSS 解析：电影评级从 description 提取（力荐=5 推荐=4），缺评级为 null', () => {
    const rss = [
        buildItem('看过驯龙高手', 'https://movie.douban.com/subject/2353023/', '<p>推荐: 力荐</p>', 'Mon, 06 Dec 2026 08:00:00 GMT'),
        buildItem('看过末日地堡 第一季', 'https://movie.douban.com/subject/35468745/', '<p>推荐: 推荐</p>', 'Mon, 06 Dec 2026 05:00:00 GMT'),
        buildItem('看过无评级影片', 'https://movie.douban.com/subject/1111111/', '<p>标签: 科幻</p>', 'Mon, 06 Dec 2026 04:00:00 GMT')
    ].join('\n');

    const { movies } = parseRssInterestItems(rss);
    assert.equal(movies.length, 3);
    assert.deepEqual(movies.map(m => m.rating), [5, 4, null], '力荐=5星、推荐=4星、无评级=null，不得写死 4 星');
});

test('RSS 解析：图书只收「读过」，想读/在读丢弃；音乐条目不进入任何分类', () => {
    const rss = [
        buildItem('读过伊凡·伊里奇之死', 'https://book.douban.com/subject/35491439/', '', 'Mon, 06 Dec 2026 03:00:00 GMT'),
        buildItem('想读专业投机原理', 'https://book.douban.com/subject/30347305/', '', 'Mon, 06 Dec 2026 02:00:00 GMT'),
        buildItem('听过沉浮', 'https://music.douban.com/subject/35637575/', '', 'Mon, 06 Dec 2026 01:00:00 GMT')
    ].join('\n');

    const { movies, books } = parseRssInterestItems(rss);
    assert.equal(movies.length, 0);
    assert.equal(books.length, 1);
    assert.equal(books[0].title, '伊凡·伊里奇之死');
    assert.equal(books[0].status, '读过');
});

test('RSS 解析：标题去除状态前缀且保留原义，无状态前缀条目丢弃', () => {
    const rss = [
        buildItem('读过把时间当作朋友（第3版）', 'https://book.douban.com/subject/25749845/', '', 'Mon, 06 Dec 2026 00:00:00 GMT'),
        buildItem('非标准标题条目', 'https://book.douban.com/subject/1234567/', '', 'Sun, 05 Dec 2026 23:00:00 GMT')
    ].join('\n');

    const { books } = parseRssInterestItems(rss);
    assert.equal(books.length, 1, '无状态前缀的异常条目不得混入');
    assert.equal(books[0].title, '把时间当作朋友（第3版）');
});

test('同步脚本与首页渲染均由 parseRssInterestItems 驱动（防回归）', () => {
    const source = fs.readFileSync(path.join(ROOT, 'scripts/sync-douban.mjs'), 'utf8');
    assert.ok(source.includes('parseRssInterestItems(rssText)'), '主流程必须调用 parseRssInterestItems');
    assert.ok(!/rating:\s*4[,}]/.test(source), '不得再出现写死的 rating: 4');
    assert.ok(source.includes('status === "看过"'), '电影必须校验看过状态');
    assert.ok(source.includes('status === "读过"'), '图书必须校验读过状态');
});

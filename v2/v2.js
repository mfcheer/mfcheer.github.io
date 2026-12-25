(function initV2Desk() {
    const $ = (id) => document.getElementById(id);

    // 1. 深浅主题切换（与全站共用 localStorage.theme）
    const themeBtn = $('v2ThemeBtn');
    const themeIcon = $('v2ThemeIcon');
    function syncThemeIcon() {
        const current = document.documentElement.getAttribute('data-theme');
        if (themeIcon) themeIcon.textContent = current === 'dark' ? '☀' : '☾';
    }
    syncThemeIcon();
    if (themeBtn) {
        themeBtn.addEventListener('click', () => {
            const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
            document.documentElement.setAttribute('data-theme', next);
            try { localStorage.setItem('theme', next); } catch (_) {}
            syncThemeIcon();
        });
    }

    // 2. 轻量灯箱
    const lightbox = $('v2Lightbox');
    const lightboxImg = $('v2LightboxImg');
    const lightboxCaption = $('v2LightboxCaption');
    const lightboxClose = $('v2LightboxClose');

    function openLightbox(src, caption = '') {
        if (!lightbox || !lightboxImg) return;
        lightboxImg.src = src;
        lightboxImg.alt = caption || '预览图片';
        if (lightboxCaption) lightboxCaption.textContent = caption;
        lightbox.hidden = false;
    }
    function closeLightbox() {
        if (!lightbox) return;
        lightbox.hidden = true;
        if (lightboxImg) lightboxImg.src = '';
    }
    if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
    if (lightbox) {
        lightbox.addEventListener('click', (e) => {
            if (e.target === lightbox) closeLightbox();
        });
    }
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && lightbox && !lightbox.hidden) closeLightbox();
    });

    // 3. 工具函数
    async function fetchJson(url) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
    }

    function resolveAsset(src) {
        if (!src) return '';
        if (/^https?:\/\//i.test(src) || src.startsWith('/')) return src;
        return `/${src.replace(/^\.?\//, '')}`;
    }

    function getBeijingDateStr(date = new Date()) {
        try {
            const parts = new Intl.DateTimeFormat('zh-CN', {
                timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit'
            }).formatToParts(date);
            const val = (t) => parts.find((p) => p.type === t)?.value;
            return `${val('year')}-${val('month')}-${val('day')}`;
        } catch (_) {
            return date.toISOString().slice(0, 10);
        }
    }

    function formatRelativeDate(dateStr) {
        if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
        const [y, m, d] = dateStr.split('-').map(Number);
        const [cy, cm, cd] = getBeijingDateStr().split('-').map(Number);
        const diff = Math.round((Date.UTC(cy, cm - 1, cd) - Date.UTC(y, m - 1, d)) / 86400000);
        if (diff === 0) return '今天';
        if (diff === 1) return '昨天';
        if (diff === 2) return '前天';
        return y === cy ? `${m}月${d}日` : `${y}年${m}月${d}日`;
    }

    function formatMomentTime(raw) {
        if (!raw) return '';
        const cleaned = String(raw).trim().replace(/\//g, '-');
        const [datePart, timePart = ''] = cleaned.split(/\s+/);
        const rel = formatRelativeDate(datePart);
        if (rel === '今天' || rel === '昨天' || rel === '前天') {
            return timePart ? `${rel} ${timePart}` : rel;
        }
        return datePart ? datePart.slice(5) : raw;
    }

    // 4. 助手日记翻页手账
    let diaryEntries = [];
    let diaryIndex = 0;

    function renderDiary(index, animate = false) {
        if (!diaryEntries.length) return;
        diaryIndex = Math.max(0, Math.min(index, diaryEntries.length - 1));
        const entry = diaryEntries[diaryIndex];
        const stage = $('v2DiaryStage');

        const paint = () => {
            const dateEl = $('v2DiaryDate');
            const relEl = $('v2DiaryRel');
            const posEl = $('v2DiaryPos');
            const punchEl = $('v2DiaryPunchline');
            const contentEl = $('v2DiaryContent');
            const footEl = $('v2DiaryFootnote');
            const prevBtn = $('v2DiaryPrev');
            const nextBtn = $('v2DiaryNext');

            if (dateEl) dateEl.textContent = `${(entry.date || '').replace(/-/g, '.')}${entry.dayOfWeek ? ` · ${entry.dayOfWeek}` : ''}`;
            if (relEl) relEl.textContent = formatRelativeDate(entry.date);
            if (posEl) posEl.textContent = `${diaryIndex + 1} / ${diaryEntries.length}`;
            if (punchEl) punchEl.textContent = entry.punchline || '';

            if (contentEl) {
                contentEl.textContent = '';
                const paragraphs = String(entry.content || '').trim().split(/\n\s*\n/).filter(Boolean);
                for (const text of paragraphs) {
                    const p = document.createElement('p');
                    p.textContent = text;
                    contentEl.appendChild(p);
                }
            }

            if (footEl) {
                footEl.textContent = '';
                const raw = entry.footnote || '';
                const tags = Array.isArray(raw) ? raw : String(raw).split(/\s*·\s*/).map((s) => s.trim()).filter(Boolean);
                for (const tag of tags) {
                    const span = document.createElement('span');
                    span.className = 'v2-stamp';
                    span.textContent = tag;
                    footEl.appendChild(span);
                }
            }

            // diaryEntries 为降序：index + 1 更早，index - 1 更新
            if (prevBtn) prevBtn.disabled = diaryIndex >= diaryEntries.length - 1;
            if (nextBtn) nextBtn.disabled = diaryIndex <= 0;
        };

        if (animate && stage) {
            stage.classList.add('is-fading');
            setTimeout(() => {
                paint();
                stage.classList.remove('is-fading');
            }, 90);
        } else {
            paint();
        }
    }

    const prevBtn = $('v2DiaryPrev');
    const nextBtn = $('v2DiaryNext');
    if (prevBtn) prevBtn.addEventListener('click', () => renderDiary(diaryIndex + 1, true));
    if (nextBtn) nextBtn.addEventListener('click', () => renderDiary(diaryIndex - 1, true));

    document.addEventListener('keydown', (e) => {
        if (lightbox && !lightbox.hidden) return;
        if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
        if (e.key === 'ArrowLeft' && diaryIndex < diaryEntries.length - 1) renderDiary(diaryIndex + 1, true);
        if (e.key === 'ArrowRight' && diaryIndex > 0) renderDiary(diaryIndex - 1, true);
    });

    const bookEl = $('v2DiaryBook');
    if (bookEl) {
        let touchStartX = 0;
        let touchStartY = 0;
        bookEl.addEventListener('touchstart', (e) => {
            if (!e.touches.length) return;
            touchStartX = e.touches[0].clientX;
            touchStartY = e.touches[0].clientY;
        }, { passive: true });
        bookEl.addEventListener('touchend', (e) => {
            if (!e.changedTouches.length) return;
            const dx = e.changedTouches[0].clientX - touchStartX;
            const dy = e.changedTouches[0].clientY - touchStartY;
            if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
            if (dx > 0 && diaryIndex < diaryEntries.length - 1) renderDiary(diaryIndex + 1, true);
            if (dx < 0 && diaryIndex > 0) renderDiary(diaryIndex - 1, true);
        }, { passive: true });
    }

    // 5. 并行拉取站内真实数据
    Promise.allSettled([
        fetchJson('/data/diary.json'),
        fetchJson('/data/moments.json'),
        fetchJson('/data/gallery.json'),
        fetchJson('/data/media.json'),
        fetchJson('/data/blog-index.json'),
        fetchJson('/data/uses.json')
    ]).then(([diaryRes, momentsRes, galleryRes, mediaRes, blogRes, usesRes]) => {
        // 日记
        if (diaryRes.status === 'fulfilled' && Array.isArray(diaryRes.value) && diaryRes.value.length) {
            diaryEntries = diaryRes.value;
            const paramDate = new URLSearchParams(window.location.search).get('diary');
            const targetIdx = paramDate ? diaryEntries.findIndex((d) => d.date === paramDate) : 0;
            renderDiary(targetIdx >= 0 ? targetIdx : 0, false);
            const allLink = $('v2DiaryAllLink');
            if (allLink) allLink.textContent = `全部 ${diaryEntries.length} 篇手记 →`;
        } else {
            const p = $('v2DiaryPunchline');
            if (p) p.textContent = '手账暂时未能加载';
        }

        // 说说
        const momentsList = $('v2MomentsList');
        if (momentsRes.status === 'fulfilled' && Array.isArray(momentsRes.value) && momentsRes.value.length) {
            const items = momentsRes.value;
            const moreEl = $('v2MomentsMore');
            if (moreEl) moreEl.textContent = `全部 ${items.length} 条 →`;
            const liveText = $('v2LiveText');
            if (liveText) liveText.textContent = `最近更新 · ${formatMomentTime(items[0].date)}`;

            if (momentsList) {
                momentsList.textContent = '';
                for (const m of items.slice(0, 4)) {
                    const row = document.createElement('div');
                    row.className = 'v2-moment-item';

                    const time = document.createElement('span');
                    time.className = 'v2-moment-time';
                    time.textContent = formatMomentTime(m.date);

                    const body = document.createElement('div');
                    body.className = 'v2-moment-body';

                    const text = document.createElement('p');
                    text.className = 'v2-moment-text';
                    const rawText = String(m.text || '').trim();
                    text.textContent = rawText.length > 140 ? `${rawText.slice(0, 140)}…` : (rawText || '分享了图片');
                    body.appendChild(text);

                    if (Array.isArray(m.images) && m.images.length) {
                        const thumbs = document.createElement('div');
                        thumbs.className = 'v2-moment-thumbs';
                        for (const img of m.images.slice(0, 3)) {
                            const src = resolveAsset(img.src);
                            if (!src) continue;
                            const el = document.createElement('img');
                            el.className = 'v2-moment-thumb';
                            el.src = src;
                            el.alt = rawText.slice(0, 30) || '说说配图';
                            el.loading = 'lazy';
                            el.addEventListener('click', () => openLightbox(src, rawText));
                            thumbs.appendChild(el);
                        }
                        if (thumbs.childElementCount) body.appendChild(thumbs);
                    }

                    row.append(time, body);
                    momentsList.appendChild(row);
                }
            }
        } else if (momentsList) {
            momentsList.innerHTML = '<p class="v2-loading">暂时未能读取说说。</p>';
        }

        // 相册切片
        if (galleryRes.status === 'fulfilled' && galleryRes.value?.albums) {
            const photos = galleryRes.value.albums.flatMap((a) => (a.photos || []).map((p) => ({ ...p, albumTitle: a.title })));
            const more = $('v2GalleryMore');
            if (more) more.textContent = `${galleryRes.value.total || photos.length} 张 →`;
            const grid = $('v2GalleryGrid');
            if (grid) {
                grid.textContent = '';
                for (const photo of photos.slice(0, 4)) {
                    const thumbSrc = resolveAsset(photo.thumb || photo.src);
                    const fullSrc = resolveAsset(photo.src || photo.thumb);
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'v2-gallery-btn';
                    btn.setAttribute('aria-label', photo.albumTitle || '查看照片');
                    const img = document.createElement('img');
                    img.className = 'v2-gallery-img';
                    img.src = thumbSrc;
                    img.alt = photo.albumTitle || '相册照片';
                    img.loading = 'lazy';
                    btn.appendChild(img);
                    btn.addEventListener('click', () => openLightbox(fullSrc, [photo.albumTitle, photo.date].filter(Boolean).join(' · ')));
                    grid.appendChild(btn);
                }
            }
        }

        // 书影音切片（最近 3 影视 + 2 书籍）
        if (mediaRes.status === 'fulfilled' && mediaRes.value) {
            const movies = (mediaRes.value.movies || []).slice(0, 3);
            const books = (mediaRes.value.books || []).slice(0, 2);
            const picks = [...movies, ...books];
            const row = $('v2MediaRow');
            if (row) {
                row.textContent = '';
                for (const item of picks) {
                    const link = document.createElement('a');
                    link.className = 'v2-media-item';
                    link.href = item.link || '/#media';
                    if (item.link) {
                        link.target = '_blank';
                        link.rel = 'noopener noreferrer';
                    }
                    const img = document.createElement('img');
                    img.className = 'v2-media-cover';
                    img.src = resolveAsset(item.cover);
                    img.alt = item.title || '';
                    img.loading = 'lazy';
                    const name = document.createElement('span');
                    name.className = 'v2-media-title';
                    name.textContent = item.title || '';
                    link.append(img, name);
                    row.appendChild(link);
                }
            }
        }

        // 日志归档摘要
        if (blogRes.status === 'fulfilled' && blogRes.value) {
            const el = $('v2BlogSummary');
            if (el) el.textContent = `${blogRes.value.count || (blogRes.value.posts || []).length} 篇技术与生活随笔 · /blog/ →`;
        }

        // 在用清单摘要
        if (usesRes.status === 'fulfilled' && usesRes.value) {
            const hw = (usesRes.value.hardware || []).slice(0, 2).map((x) => x.name);
            const sw = (usesRes.value.software || []).slice(0, 3).map((x) => x.name);
            const names = [...hw, ...sw].filter(Boolean);
            const el = $('v2UsesSummary');
            if (el && names.length) el.textContent = `${names.join(' · ')} 等 · /uses/ →`;
        }
    });
})();

(function initBroadsheetV2() {
    const $ = (id) => document.getElementById(id);
    const canHover = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    // 1. 日版 / 夜读模式切换（与全站共用 localStorage.theme）
    const themeBtn = $('v2ThemeBtn');
    function syncThemeBtn() {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        if (themeBtn) themeBtn.textContent = isDark ? '日版' : '夜读';
    }
    syncThemeBtn();
    if (themeBtn) {
        themeBtn.addEventListener('click', () => {
            const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
            document.documentElement.setAttribute('data-theme', next);
            try { localStorage.setItem('theme', next); } catch (_) {}
            syncThemeBtn();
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
        lightboxImg.alt = caption || '大图预览';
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

    function formatMomentTime(raw) {
        if (!raw) return '';
        const cleaned = String(raw).trim().replace(/\//g, '-');
        const [datePart, timePart = ''] = cleaned.split(/\s+/);
        if (!datePart || !/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return raw;
        const [y, m, d] = datePart.split('-').map(Number);
        const [cy, cm, cd] = getBeijingDateStr().split('-').map(Number);
        const diff = Math.round((Date.UTC(cy, cm - 1, cd) - Date.UTC(y, m - 1, d)) / 86400000);
        if (diff === 0) return timePart ? `今日 ${timePart}` : '今日';
        if (diff === 1) return timePart ? `昨日 ${timePart}` : '昨日';
        return `${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}${timePart ? ` ${timePart}` : ''}`;
    }

    // 4. 头版手记状态与渲染
    let diaryEntries = [];
    let diaryIndex = 0;

    function renderDiary(index, animate = false) {
        if (!diaryEntries.length) return;
        diaryIndex = Math.max(0, Math.min(index, diaryEntries.length - 1));
        const entry = diaryEntries[diaryIndex];
        const issueNo = String(diaryEntries.length - diaryIndex).padStart(3, '0');
        const scrollWrap = document.querySelector('.lead-scroll');

        const paint = () => {
            const editionEl = $('v2EditionLabel');
            const earDate = $('v2EarDate');
            const earIssue = $('v2EarIssue');
            const posEl = $('v2DiaryPos');
            const punchEl = $('v2DiaryPunchline');
            const deckEl = $('v2DiaryDeck');
            const contentEl = $('v2DiaryContent');
            const prevBtn = $('v2DiaryPrev');
            const nextBtn = $('v2DiaryNext');

            if (editionEl) editionEl.textContent = `NO. ${issueNo} · 每日 22:00 截稿`;
            if (earDate) earDate.textContent = (entry.date || '').replace(/-/g, '.');
            if (earIssue) earIssue.textContent = `${entry.dayOfWeek || ''} · 第 ${diaryEntries.length - diaryIndex} 期`;
            if (posEl) posEl.textContent = `${diaryIndex + 1} / ${diaryEntries.length}`;
            if (punchEl) punchEl.textContent = entry.punchline || '';

            const footnote = Array.isArray(entry.footnote) ? entry.footnote.join(' · ') : (entry.footnote || '');
            if (deckEl) deckEl.textContent = footnote;

            if (contentEl) {
                contentEl.textContent = '';
                const paragraphs = String(entry.content || '').trim().split(/\n\s*\n/).filter(Boolean);
                for (const text of paragraphs) {
                    const p = document.createElement('p');
                    p.textContent = text;
                    contentEl.appendChild(p);
                }
            }
            if (scrollWrap) scrollWrap.scrollTop = 0;
            if (prevBtn) prevBtn.disabled = diaryIndex >= diaryEntries.length - 1;
            if (nextBtn) nextBtn.disabled = diaryIndex <= 0;
        };

        if (animate && scrollWrap) {
            scrollWrap.classList.add('is-fading');
            setTimeout(() => {
                paint();
                scrollWrap.classList.remove('is-fading');
            }, 90);
        } else {
            paint();
        }
    }

    const prevBtn = $('v2DiaryPrev');
    const nextBtn = $('v2DiaryNext');
    if (prevBtn) prevBtn.addEventListener('click', () => renderDiary(diaryIndex + 1, true));
    if (nextBtn) nextBtn.addEventListener('click', () => renderDiary(diaryIndex - 1, true));

    // 触屏左右滑动翻期
    const frontStage = $('v2FrontStage');
    if (frontStage) {
        let sx = 0;
        let sy = 0;
        frontStage.addEventListener('touchstart', (e) => {
            if (!e.touches.length) return;
            sx = e.touches[0].clientX;
            sy = e.touches[0].clientY;
        }, { passive: true });
        frontStage.addEventListener('touchend', (e) => {
            if (!e.changedTouches.length) return;
            const dx = e.changedTouches[0].clientX - sx;
            const dy = e.changedTouches[0].clientY - sy;
            if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
            if (dx > 0 && diaryIndex < diaryEntries.length - 1) renderDiary(diaryIndex + 1, true);
            if (dx < 0 && diaryIndex > 0) renderDiary(diaryIndex - 1, true);
        }, { passive: true });
    }

    // 5. 底部 4 个副刊抽屉（桌面 Hover + 点击固定；手机点击展开）
    const drawer = $('v2Drawer');
    const drawerTitle = $('v2DrawerTitle');
    const drawerLink = $('v2DrawerLink');
    const drawerBody = $('v2DrawerBody');
    const drawerClose = $('v2DrawerClose');
    const backdrop = $('v2Backdrop');
    const dockTabs = Array.from(document.querySelectorAll('.dock-tab'));

    const state = {
        moments: [],
        photos: [],
        photoTotal: 0,
        media: [],
        blogCount: 0,
        usesSummary: '常用软硬件设备'
    };

    let activePanel = null;
    let pinnedPanel = false;
    let closeTimer = null;

    function buildWireDrawer() {
        const wrap = document.createElement('div');
        wrap.className = 'wire-grid';
        for (const m of state.moments.slice(0, 3)) {
            const card = document.createElement('article');
            card.className = 'wire-card';

            const time = document.createElement('time');
            time.className = 'wire-time';
            time.textContent = formatMomentTime(m.date);

            const p = document.createElement('p');
            p.className = 'wire-text';
            const raw = String(m.text || '').trim();
            p.textContent = raw.length > 120 ? `${raw.slice(0, 120)}…` : (raw || '分享了图片');
            card.append(time, p);

            if (Array.isArray(m.images) && m.images.length) {
                const thumbs = document.createElement('div');
                thumbs.className = 'wire-thumbs';
                for (const img of m.images.slice(0, 3)) {
                    const src = resolveAsset(img.src);
                    if (!src) continue;
                    const el = document.createElement('img');
                    el.className = 'wire-thumb';
                    el.src = src;
                    el.alt = raw.slice(0, 24) || '说说配图';
                    el.loading = 'lazy';
                    el.addEventListener('click', () => openLightbox(src, raw));
                    thumbs.appendChild(el);
                }
                if (thumbs.childElementCount) card.appendChild(thumbs);
            }
            wrap.appendChild(card);
        }
        return wrap;
    }

    function buildGalleryDrawer() {
        const grid = document.createElement('div');
        grid.className = 'photo-drawer-grid';
        const picks = state.photos.slice(0, 4);
        if (!picks.length) {
            grid.textContent = '暂无相册照片。';
            return grid;
        }

        const figure = document.createElement('figure');
        figure.className = 'photo-feature-wrap';
        const mainImg = document.createElement('img');
        mainImg.className = 'photo-feature-img';
        const cap = document.createElement('figcaption');
        cap.className = 'photo-feature-cap';
        const capLeft = document.createElement('span');
        const capRight = document.createElement('span');
        capRight.textContent = '点击放大';
        cap.append(capLeft, capRight);
        figure.append(mainImg, cap);

        const contact = document.createElement('div');
        contact.className = 'photo-contact-grid';

        let selectedPhoto = picks[0];
        function selectPhoto(photo, btnEl) {
            selectedPhoto = photo;
            mainImg.src = resolveAsset(photo.thumb || photo.src);
            mainImg.alt = photo.albumTitle || '相册选帧';
            capLeft.textContent = [photo.albumTitle || '相册选帧', photo.date].filter(Boolean).join(' · ');
            contact.querySelectorAll('.photo-contact-btn').forEach((b) => b.classList.toggle('is-selected', b === btnEl));
        }

        mainImg.addEventListener('click', () => {
            openLightbox(resolveAsset(selectedPhoto.src || selectedPhoto.thumb), capLeft.textContent);
        });

        picks.forEach((photo, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'photo-contact-btn';
            btn.setAttribute('aria-label', photo.albumTitle || `选帧 ${idx + 1}`);
            const img = document.createElement('img');
            img.src = resolveAsset(photo.thumb || photo.src);
            img.alt = photo.albumTitle || '';
            img.loading = 'lazy';
            btn.appendChild(img);
            btn.addEventListener('click', () => selectPhoto(photo, btn));
            if (canHover) btn.addEventListener('mouseenter', () => selectPhoto(photo, btn));
            contact.appendChild(btn);
            if (idx === 0) selectPhoto(photo, btn);
        });

        grid.append(figure, contact);
        return grid;
    }

    function buildCultureDrawer() {
        const row = document.createElement('div');
        row.className = 'culture-grid';
        for (const item of state.media) {
            const a = document.createElement('a');
            a.className = 'culture-item';
            a.href = item.link || '/#media';
            if (item.link) {
                a.target = '_blank';
                a.rel = 'noopener noreferrer';
            }
            const img = document.createElement('img');
            img.className = 'culture-cover';
            img.src = resolveAsset(item.cover);
            img.alt = item.title || '';
            img.loading = 'lazy';
            const name = document.createElement('span');
            name.className = 'culture-name';
            name.textContent = item.title || '';
            const meta = document.createElement('span');
            meta.className = 'culture-meta';
            meta.textContent = [item.kind, item.date].filter(Boolean).join(' · ');
            a.append(img, name, meta);
            row.appendChild(a);
        }
        return row;
    }

    function buildIndexDrawer() {
        const grid = document.createElement('div');
        grid.className = 'index-grid';

        const rows = [
            { key: '日志归档', val: `${state.blogCount || 625} 篇随笔 · /blog/ →`, href: '/blog/' },
            { key: '在用清单', val: `${state.usesSummary} →`, href: '/uses/' },
            { key: '手记全集', val: `全部 ${diaryEntries.length || '--'} 期 · /diary/ →`, href: '/diary/' },
            { key: '个人作品', val: 'CamGame · Still · TripNote →', href: '/#projects' }
        ];
        for (const r of rows) {
            const a = document.createElement('a');
            a.className = 'index-row';
            a.href = r.href;
            const strong = document.createElement('strong');
            strong.textContent = r.key;
            const span = document.createElement('span');
            span.textContent = r.val;
            a.append(strong, span);
            grid.appendChild(a);
        }

        const contactRow = document.createElement('div');
        contactRow.className = 'index-row';
        contactRow.style.gridColumn = '1 / -1';
        contactRow.innerHTML = '<strong>订阅与联系</strong><div class="index-inline-links"><a href="https://github.com/mfcheer" target="_blank" rel="noopener noreferrer">GitHub</a><a href="/atom.xml">RSS</a><a href="/#contact">联系方式</a><a href="/">原版首页</a></div>';
        grid.appendChild(contactRow);
        return grid;
    }

    const panelMeta = {
        wire: { title: '01 · 电报快讯（最新说说）', href: '/moments/', linkText: '全部说说 →', build: buildWireDrawer },
        gallery: { title: '02 · 摄影副刊（近期选帧）', href: '/gallery/', linkText: '全部相册 →', build: buildGalleryDrawer },
        culture: { title: '03 · 书影音角（豆瓣同步）', href: '/#media', linkText: '完整书影音 →', build: buildCultureDrawer },
        index: { title: '04 · 分类索引与个人底色', href: '/blog/', linkText: '进入日志 →', build: buildIndexDrawer }
    };

    function openPanel(key, pin = false) {
        clearTimeout(closeTimer);
        const meta = panelMeta[key];
        if (!meta || !drawer || !drawerBody) return;
        activePanel = key;
        if (pin) pinnedPanel = true;
        if (drawerTitle) drawerTitle.textContent = meta.title;
        if (drawerLink) {
            drawerLink.href = meta.href;
            drawerLink.textContent = meta.linkText;
        }
        drawerBody.textContent = '';
        drawerBody.appendChild(meta.build());
        drawer.classList.add('is-open');
        if (backdrop) backdrop.classList.add('is-open');
        dockTabs.forEach((t) => {
            const on = t.dataset.panel === key;
            t.classList.toggle('is-active', on);
            t.setAttribute('aria-expanded', String(on));
        });
    }

    function closePanel(force = false) {
        clearTimeout(closeTimer);
        if (!force && pinnedPanel) return;
        activePanel = null;
        pinnedPanel = false;
        if (drawer) drawer.classList.remove('is-open');
        if (backdrop) backdrop.classList.remove('is-open');
        dockTabs.forEach((t) => {
            t.classList.remove('is-active');
            t.setAttribute('aria-expanded', 'false');
        });
    }

    function scheduleClose() {
        if (pinnedPanel) return;
        clearTimeout(closeTimer);
        closeTimer = setTimeout(() => closePanel(false), 150);
    }

    dockTabs.forEach((tab) => {
        const key = tab.dataset.panel;
        if (canHover) {
            tab.addEventListener('mouseenter', () => {
                if (!pinnedPanel) openPanel(key, false);
            });
            tab.addEventListener('mouseleave', scheduleClose);
        }
        tab.addEventListener('click', () => {
            if (activePanel === key && (pinnedPanel || !canHover)) {
                closePanel(true);
            } else {
                openPanel(key, true);
            }
        });
    });

    if (drawer && canHover) {
        drawer.addEventListener('mouseenter', () => clearTimeout(closeTimer));
        drawer.addEventListener('mouseleave', scheduleClose);
    }
    if (drawerClose) drawerClose.addEventListener('click', () => closePanel(true));
    if (backdrop) backdrop.addEventListener('click', () => closePanel(true));

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (lightbox && !lightbox.hidden) closeLightbox();
            else if (activePanel) closePanel(true);
            return;
        }
        if (lightbox && !lightbox.hidden) return;
        if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
        if (e.key === 'ArrowLeft' && diaryIndex < diaryEntries.length - 1) renderDiary(diaryIndex + 1, true);
        if (e.key === 'ArrowRight' && diaryIndex > 0) renderDiary(diaryIndex - 1, true);
    });

    // 6. 并行拉取站内真实数据
    Promise.allSettled([
        fetchJson('/data/diary.json'),
        fetchJson('/data/moments.json'),
        fetchJson('/data/gallery.json'),
        fetchJson('/data/media.json'),
        fetchJson('/data/blog-index.json'),
        fetchJson('/data/uses.json')
    ]).then(([diaryRes, momentsRes, galleryRes, mediaRes, blogRes, usesRes]) => {
        if (diaryRes.status === 'fulfilled' && Array.isArray(diaryRes.value) && diaryRes.value.length) {
            diaryEntries = diaryRes.value;
            const paramDate = new URLSearchParams(window.location.search).get('diary');
            const idx = paramDate ? diaryEntries.findIndex((d) => d.date === paramDate) : 0;
            renderDiary(idx >= 0 ? idx : 0, false);
        } else {
            const p = $('v2DiaryPunchline');
            if (p) p.textContent = '今日手账暂未送达';
        }

        if (momentsRes.status === 'fulfilled' && Array.isArray(momentsRes.value) && momentsRes.value.length) {
            state.moments = momentsRes.value;
            const countEl = $('v2CountWire');
            if (countEl) countEl.textContent = String(state.moments.length);
            const liveTime = $('v2LiveTime');
            if (liveTime) liveTime.textContent = `${formatMomentTime(state.moments[0].date)} 更新`;
            const peek = $('v2PeekWire');
            if (peek) {
                const first = String(state.moments[0].text || '').replace(/\s+/g, ' ').trim();
                peek.textContent = `${formatMomentTime(state.moments[0].date)} · ${first || '分享了图片'}`;
            }
        }

        if (galleryRes.status === 'fulfilled' && galleryRes.value?.albums) {
            state.photos = galleryRes.value.albums.flatMap((a) => (a.photos || []).map((p) => ({ ...p, albumTitle: a.title })));
            state.photoTotal = galleryRes.value.total || state.photos.length;
            const countEl = $('v2CountGallery');
            if (countEl) countEl.textContent = String(state.photoTotal);
            const peek = $('v2PeekGallery');
            if (peek && state.photos[0]) peek.textContent = `最新 · ${state.photos[0].albumTitle || '相册选帧'}`;
        }

        if (mediaRes.status === 'fulfilled' && mediaRes.value) {
            const movies = (mediaRes.value.movies || []).slice(0, 3).map((x) => ({ ...x, kind: '影视' }));
            const books = (mediaRes.value.books || []).slice(0, 2).map((x) => ({ ...x, kind: '书籍' }));
            state.media = [...movies, ...books];
            const peek = $('v2PeekCulture');
            if (peek && state.media.length) peek.textContent = state.media.slice(0, 3).map((x) => x.title).join(' · ');
        }

        if (blogRes.status === 'fulfilled' && blogRes.value) {
            state.blogCount = blogRes.value.count || (blogRes.value.posts || []).length;
            const countEl = $('v2CountBlog');
            if (countEl) countEl.textContent = String(state.blogCount);
        }

        if (usesRes.status === 'fulfilled' && usesRes.value) {
            const hw = (usesRes.value.hardware || []).slice(0, 2).map((x) => x.name);
            const sw = (usesRes.value.software || []).slice(0, 2).map((x) => x.name);
            const names = [...hw, ...sw].filter(Boolean);
            if (names.length) state.usesSummary = names.join(' · ');
        }
    });
})();

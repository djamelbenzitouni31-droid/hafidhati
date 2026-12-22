(() => {
  'use strict';

  const STORAGE_KEY = 'hafidhati_items_v1';
  const META_KEY = 'hafidhati_meta_v1';
  const DRAFT_KEY = 'hafidhati_draft_v1';

  const CATEGORIES = [
    { id: 'all', label: 'الكل' },
    { id: 'pinned', label: 'المثبّتة' },
    { id: 'note', label: 'ملاحظات' },
    { id: 'link', label: 'روابط' },
    { id: 'phone', label: 'أرقام' },
    { id: 'code', label: 'أكواد' },
    { id: 'important', label: 'مهم' },
  ];

  const CAT_LABELS = {
    note: 'ملاحظة',
    link: 'رابط',
    phone: 'رقم',
    code: 'كود',
    important: 'مهم',
  };

  let memoryItems = [];
  let memoryMeta = { autoPaste: true, hasSeeded: false, theme: 'auto' };
  let storageAvailable = true;

  function testStorage() {
    try {
      const k = '__hafidhati_test__';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      return true;
    } catch (e) {
      return false;
    }
  }

  storageAvailable = testStorage();

  function loadMeta() {
    if (!storageAvailable) return { ...memoryMeta };
    try {
      const raw = localStorage.getItem(META_KEY);
      if (!raw) return { autoPaste: true, hasSeeded: false, theme: 'auto' };
      const p = JSON.parse(raw);
      return {
        autoPaste: typeof p.autoPaste === 'boolean' ? p.autoPaste : true,
        hasSeeded: Boolean(p.hasSeeded),
        theme: ['auto', 'light', 'dark'].includes(p.theme) ? p.theme : 'auto',
      };
    } catch (e) {
      return { autoPaste: true, hasSeeded: false, theme: 'auto' };
    }
  }

  function saveMeta(m) {
    memoryMeta = { ...m };
    if (!storageAvailable) return;
    try {
      localStorage.setItem(META_KEY, JSON.stringify(m));
    } catch (e) {}
  }

  function loadItems() {
    if (!storageAvailable) return memoryItems;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const p = JSON.parse(raw);
      return Array.isArray(p) ? p : [];
    } catch (e) {
      return [];
    }
  }

  function saveItems(list) {
    memoryItems = list;
    if (!storageAvailable) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (e) {
      showToast('تعذّر الحفظ — قد تكون مساحة المتصفح ممتلئة', 'error');
    }
  }

  function loadDraft() {
    if (!storageAvailable) return '';
    try {
      return localStorage.getItem(DRAFT_KEY) || '';
    } catch (e) {
      return '';
    }
  }

  function saveDraft(val) {
    if (!storageAvailable) return;
    try {
      if (val) localStorage.setItem(DRAFT_KEY, val);
      else localStorage.removeItem(DRAFT_KEY);
    } catch (e) {}
  }

  // Request persistent storage on Android Chrome so saved notes aren't evicted
  if (navigator.storage && typeof navigator.storage.persist === 'function') {
    navigator.storage.persist().catch(() => {});
  }

  // State
  let meta = loadMeta();
  let items = loadItems();
  let activeFilter = 'all';
  let searchQuery = '';
  let sortMode = 'newest';
  let expandedIds = new Set();
  let editingId = null;
  let lastDeleted = null;
  let toastTimer = null;
  let highlightId = null;
  let deferredPrompt = null;

  // DOM
  const el = (id) => document.getElementById(id);
  const themeColorMeta = el('themeColorMeta');
  const btnTheme = el('btnTheme');
  const themeIcon = el('themeIcon');
  const offlineBadge = el('offlineBadge');
  const installBanner = el('installBanner');
  const btnInstallApp = el('btnInstallApp');
  const btnDismissInstall = el('btnDismissInstall');
  const btnInstallFromGuide = el('btnInstallFromGuide');

  const btnPasteSave = el('btnPasteSave');
  const btnToggleTitle = el('btnToggleTitle');
  const titleWrap = el('titleWrap');
  const noteTitle = el('noteTitle');
  const noteInput = el('noteInput');
  const noteCategory = el('noteCategory');
  const toggleAutoPaste = el('toggleAutoPaste');
  const btnSaveManual = el('btnSaveManual');
  const btnClearInput = el('btnClearInput');
  const pasteHint = el('pasteHint');
  const pasteHintText = el('pasteHintText');
  const btnDismissHint = el('btnDismissHint');

  const searchInput = el('searchInput');
  const btnClearSearch = el('btnClearSearch');
  const sortSelect = el('sortSelect');
  const filterStrip = el('filterStrip');
  const statsText = el('statsText');
  const storageBadge = el('storageBadge');
  const itemsList = el('itemsList');
  const emptyState = el('emptyState');
  const emptyTitle = el('emptyTitle');
  const emptySubtitle = el('emptySubtitle');
  const btnResetFilters = el('btnResetFilters');

  const editModal = el('editModal');
  const editTitle = el('editTitle');
  const editText = el('editText');
  const editCategory = el('editCategory');
  const editPinned = el('editPinned');
  const btnCloseEdit = el('btnCloseEdit');
  const btnCancelEdit = el('btnCancelEdit');
  const btnSaveEdit = el('btnSaveEdit');

  const backupModal = el('backupModal');
  const btnOpenBackup = el('btnOpenBackup');
  const btnCloseBackup = el('btnCloseBackup');
  const bkCount = el('bkCount');
  const bkPinned = el('bkPinned');
  const bkSize = el('bkSize');
  const btnExportJson = el('btnExportJson');
  const btnExportTxt = el('btnExportTxt');
  const importFile = el('importFile');
  const clearStep1 = el('clearStep1');
  const clearStep2 = el('clearStep2');
  const btnClearAllAsk = el('btnClearAllAsk');
  const btnClearCancel = el('btnClearCancel');
  const btnClearConfirm = el('btnClearConfirm');

  const guideModal = el('guideModal');
  const btnOpenGuide = el('btnOpenGuide');
  const btnCloseGuide = el('btnCloseGuide');
  const btnOkGuide = el('btnOkGuide');

  const toast = el('toast');
  const toastDot = el('toastDot');
  const toastMsg = el('toastMsg');
  const toastAction = el('toastAction');

  // Utilities
  function generateId() {
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function detectCategory(text) {
    const t = text.trim();
    if (/^https?:\/\/\S+$/i.test(t) || /^www\.\S+\.\S+$/i.test(t)) return 'link';
    const phoneClean = t.replace(/[\s\-().]/g, '');
    if (/^\+?\d{6,15}$/.test(phoneClean)) return 'phone';
    if (
      /```|function\s|const\s|let\s|var\s|import\s|class\s|SELECT\s|def\s|=>|<\w+[\s>]/i.test(t) ||
      (/[{}[\];]/.test(t) && t.includes('\n'))
    ) {
      return 'code';
    }
    return 'note';
  }

  function getSafeUrl(text) {
    const t = text.trim();
    let candidate = t;
    if (/^www\.\S+\.\S+$/i.test(t)) candidate = 'https://' + t;
    try {
      const url = new URL(candidate);
      if (url.protocol === 'http:' || url.protocol === 'https:') return url.href;
    } catch (e) {}
    return null;
  }

  function formatRelativeTime(ts) {
    const diffSec = Math.floor((Date.now() - ts) / 1000);
    if (diffSec < 15) return 'الآن';
    if (diffSec < 60) return 'منذ ثوانٍ';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return diffMin === 1 ? 'منذ دقيقة' : diffMin === 2 ? 'منذ دقيقتين' : `منذ ${diffMin} د`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return diffHr === 1 ? 'منذ ساعة' : diffHr === 2 ? 'منذ ساعتين' : `منذ ${diffHr} س`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay === 1) return 'أمس';
    if (diffDay < 7) return `منذ ${diffDay} أيام`;
    try {
      return new Intl.DateTimeFormat('ar', {
        day: 'numeric',
        month: 'short',
        year: diffDay > 365 ? 'numeric' : undefined,
      }).format(new Date(ts));
    } catch (e) {
      return new Date(ts).toLocaleDateString();
    }
  }

  // Theme management
  function applyTheme(mode) {
    const root = document.documentElement;
    if (mode === 'auto') {
      root.removeAttribute('data-theme');
      const isDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      themeColorMeta.setAttribute('content', isDark ? '#0c1412' : '#0f766e');
      themeIcon.innerHTML = '<rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>';
      btnTheme.title = 'المظهر: تلقائي (اضغط للتبديل)';
    } else if (mode === 'dark') {
      root.setAttribute('data-theme', 'dark');
      themeColorMeta.setAttribute('content', '#0c1412');
      themeIcon.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
      btnTheme.title = 'المظهر: داكن (اضغط للتبديل)';
    } else {
      root.setAttribute('data-theme', 'light');
      themeColorMeta.setAttribute('content', '#0f766e');
      themeIcon.innerHTML = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>';
      btnTheme.title = 'المظهر: فاتح (اضغط للتبديل)';
    }
  }

  btnTheme.addEventListener('click', () => {
    const order = ['auto', 'light', 'dark'];
    const next = order[(order.indexOf(meta.theme) + 1) % order.length];
    meta.theme = next;
    saveMeta(meta);
    applyTheme(next);
    const names = { auto: 'تلقائي حسب الجهاز', light: 'فاتح', dark: 'داكن' };
    showToast(`تم تغيير المظهر: ${names[next]}`);
  });

  // Online / Offline indicator
  function updateOnlineStatus() {
    offlineBadge.classList.toggle('hidden', navigator.onLine !== false);
  }
  window.addEventListener('online', updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);

  // Toast & Hint
  function showHint(message) {
    pasteHintText.textContent = message;
    pasteHint.classList.remove('hidden');
  }

  function hideHint() {
    pasteHint.classList.add('hidden');
  }

  function showToast(message, type = 'success', actionLabel = null, onAction = null) {
    clearTimeout(toastTimer);
    toastMsg.textContent = message;
    const colorVar =
      type === 'error' ? 'var(--error)' :
      type === 'warning' ? 'var(--warning)' :
      'var(--success)';
    toastDot.style.backgroundColor = colorVar;

    if (actionLabel && typeof onAction === 'function') {
      toastAction.textContent = actionLabel;
      toastAction.classList.remove('hidden');
      toastAction.onclick = () => {
        clearTimeout(toastTimer);
        toast.classList.add('hidden');
        onAction();
      };
    } else {
      toastAction.classList.add('hidden');
      toastAction.onclick = null;
    }

    toast.classList.remove('hidden');
    toastTimer = setTimeout(() => {
      toast.classList.add('hidden');
    }, actionLabel ? 5000 : 2700);
  }

  async function copyTextToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (e) {}
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  }

  function addSnippet(rawText, customTitle = '', forcedCategory = 'auto', source = 'manual') {
    const text = rawText.replace(/\r\n/g, '\n').trim();
    if (!text) {
      showToast('اكتب أو الصق نصًا أولًا', 'warning');
      return false;
    }

    const existing = items.find((it) => it.text.trim() === text);
    if (existing) {
      existing.updatedAt = Date.now();
      saveItems(items);
      activeFilter = 'all';
      searchQuery = '';
      searchInput.value = '';
      btnClearSearch.classList.add('hidden');
      highlightId = existing.id;
      render();
      showToast('هذا النص محفوظ مسبقًا — تم إبرازه لك', 'warning');
      setTimeout(() => { highlightId = null; }, 1600);
      return true;
    }

    const cat = forcedCategory === 'auto' ? detectCategory(text) : forcedCategory;
    const newItem = {
      id: generateId(),
      title: customTitle.trim(),
      text,
      category: cat,
      pinned: cat === 'important',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    items.unshift(newItem);
    saveItems(items);
    hideHint();

    if (activeFilter !== 'all' && activeFilter !== cat && !(activeFilter === 'pinned' && newItem.pinned)) {
      activeFilter = 'all';
    }
    highlightId = newItem.id;
    render();
    setTimeout(() => { highlightId = null; }, 1600);

    const label = CAT_LABELS[cat] || 'ملاحظة';
    if (source === 'share') showToast(`تم حفظ النص المُشارَك (${label})`, 'success');
    else if (source === 'paste') showToast(`تم اللصق والحفظ (${label})`, 'success');
    else showToast(`تم الحفظ (${label})`, 'success');
    return true;
  }

  function getFilteredItems() {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (activeFilter === 'pinned' && !item.pinned) return false;
      if (activeFilter !== 'all' && activeFilter !== 'pinned' && item.category !== activeFilter) return false;
      if (q) {
        const hay = `${item.title || ''} ${item.text || ''} ${CAT_LABELS[item.category] || ''}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });

    list.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (sortMode === 'oldest') return a.createdAt - b.createdAt;
      if (sortMode === 'longest') return b.text.length - a.text.length;
      return (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt);
    });
    return list;
  }

  function countForFilter(filterId) {
    if (filterId === 'all') return items.length;
    if (filterId === 'pinned') return items.filter((i) => i.pinned).length;
    return items.filter((i) => i.category === filterId).length;
  }

  function createSvgIcon(paths, size = 15) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.innerHTML = paths;
    return svg;
  }

  function renderFilters() {
    filterStrip.innerHTML = '';
    CATEGORIES.forEach((cat) => {
      const count = countForFilter(cat.id);
      const isActive = activeFilter === cat.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.setAttribute('aria-selected', String(isActive));
      btn.className = isActive ? 'pill active' : 'pill';

      const lbl = document.createElement('span');
      lbl.textContent = cat.label;
      const cnt = document.createElement('span');
      cnt.className = 'pill-count';
      cnt.textContent = String(count);

      btn.append(lbl, cnt);
      btn.addEventListener('click', () => {
        activeFilter = cat.id;
        render();
      });
      filterStrip.appendChild(btn);
    });
  }

  function renderList() {
    const filtered = getFilteredItems();
    itemsList.innerHTML = '';

    const totalChars = items.reduce((sum, i) => sum + i.text.length, 0);
    const pinnedCount = items.filter((i) => i.pinned).length;
    if (items.length === 0) {
      statsText.textContent = '0 مقتطف محفوظ';
    } else {
      const parts = [`${filtered.length} من ${items.length} مقتطف`];
      if (pinnedCount > 0) parts.push(`${pinnedCount} مثبّت`);
      parts.push(`${totalChars.toLocaleString('en-US')} حرف`);
      statsText.textContent = parts.join(' • ');
    }

    if (filtered.length === 0) {
      emptyState.classList.remove('hidden');
      const hasFilter = activeFilter !== 'all' || searchQuery.trim() !== '';
      if (hasFilter && items.length > 0) {
        emptyTitle.textContent = 'لا توجد نتائج مطابقة';
        emptySubtitle.textContent = 'جرّب كلمات بحث أخرى أو اعرض جميع النصوص المحفوظة.';
        btnResetFilters.classList.remove('hidden');
      } else {
        emptyTitle.textContent = 'لا توجد نصوص محفوظة بعد';
        emptySubtitle.textContent = 'اضغط على «لصق وحفظ مباشر» أو شارك أي نص من تطبيقات أندرويد مباشرة إلى حافظتي.';
        btnResetFilters.classList.add('hidden');
      }
      return;
    }

    emptyState.classList.add('hidden');

    filtered.forEach((item) => {
      const card = document.createElement('article');
      card.className = 'item-card' + (item.id === highlightId ? ' highlight' : '');

      const head = document.createElement('div');
      head.className = 'item-head';

      const metaDiv = document.createElement('div');
      metaDiv.className = 'item-meta';

      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = CAT_LABELS[item.category] || 'ملاحظة';
      metaDiv.appendChild(tag);

      if (item.pinned) {
        const pinTag = document.createElement('span');
        pinTag.className = 'tag tag-pin';
        pinTag.appendChild(createSvgIcon('<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>', 12));
        const tSpan = document.createElement('span');
        tSpan.textContent = 'مثبّت';
        pinTag.appendChild(tSpan);
        metaDiv.appendChild(pinTag);
      }

      const timeEl = document.createElement('span');
      timeEl.className = 'item-time';
      timeEl.textContent = formatRelativeTime(item.createdAt);
      timeEl.title = new Date(item.createdAt).toLocaleString('ar');
      metaDiv.appendChild(timeEl);

      const pinBtn = document.createElement('button');
      pinBtn.type = 'button';
      pinBtn.className = 'pin-btn' + (item.pinned ? ' pinned' : '');
      pinBtn.title = item.pinned ? 'إلغاء التثبيت' : 'تثبيت في الأعلى';
      pinBtn.setAttribute('aria-label', pinBtn.title);
      pinBtn.appendChild(createSvgIcon('<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>', 15));
      pinBtn.addEventListener('click', () => {
        item.pinned = !item.pinned;
        saveItems(items);
        render();
        showToast(item.pinned ? 'تم تثبيت المقتطف في الأعلى' : 'تم إلغاء التثبيت');
      });

      head.append(metaDiv, pinBtn);
      card.appendChild(head);

      if (item.title) {
        const titleEl = document.createElement('h3');
        titleEl.dir = 'auto';
        titleEl.className = 'item-title';
        titleEl.textContent = item.title;
        card.appendChild(titleEl);
      }

      const isLong = item.text.length > 240 || item.text.split('\n').length > 5;
      const isExpanded = expandedIds.has(item.id);
      const safeUrl = item.category === 'link' ? getSafeUrl(item.text) : null;

      if (item.category === 'code') {
        const pre = document.createElement('pre');
        pre.dir = 'ltr';
        pre.className = 'item-code' + (isLong && !isExpanded ? ' clamp-5' : '');
        pre.textContent = item.text;
        card.appendChild(pre);
      } else if (safeUrl) {
        const a = document.createElement('a');
        a.href = safeUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.dir = 'ltr';
        a.className = 'item-link';
        a.textContent = item.text;
        card.appendChild(a);
      } else {
        const p = document.createElement('p');
        p.dir = 'auto';
        p.className = 'item-text' + (isLong && !isExpanded ? ' clamp-5' : '');
        p.textContent = item.text;
        card.appendChild(p);
      }

      if (isLong) {
        const expandBtn = document.createElement('button');
        expandBtn.type = 'button';
        expandBtn.className = 'expand-btn';
        expandBtn.textContent = isExpanded ? 'عرض أقل' : 'عرض المزيد';
        expandBtn.addEventListener('click', () => {
          if (expandedIds.has(item.id)) expandedIds.delete(item.id);
          else expandedIds.add(item.id);
          renderList();
        });
        card.appendChild(expandBtn);
      }

      const actions = document.createElement('div');
      actions.className = 'item-actions';

      const group = document.createElement('div');
      group.className = 'item-actions-group';

      const btnCopy = document.createElement('button');
      btnCopy.type = 'button';
      btnCopy.className = 'act-btn act-btn-copy';
      btnCopy.appendChild(createSvgIcon('<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>', 14));
      const copyLbl = document.createElement('span');
      copyLbl.textContent = 'نسخ';
      btnCopy.appendChild(copyLbl);
      btnCopy.addEventListener('click', async () => {
        const ok = await copyTextToClipboard(item.text);
        if (ok) {
          copyLbl.textContent = 'تم النسخ';
          btnCopy.classList.add('copied');
          showToast('تم نسخ النص إلى الحافظة');
          setTimeout(() => {
            copyLbl.textContent = 'نسخ';
            btnCopy.classList.remove('copied');
          }, 1600);
        } else {
          showToast('تعذّر النسخ تلقائيًا', 'error');
        }
      });
      group.appendChild(btnCopy);

      const btnEdit = document.createElement('button');
      btnEdit.type = 'button';
      btnEdit.className = 'act-btn';
      btnEdit.appendChild(createSvgIcon('<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>', 14));
      const editLbl = document.createElement('span');
      editLbl.textContent = 'تعديل';
      btnEdit.appendChild(editLbl);
      btnEdit.addEventListener('click', () => openEditModal(item.id));
      group.appendChild(btnEdit);

      const btnShare = document.createElement('button');
      btnShare.type = 'button';
      btnShare.className = 'act-btn';
      btnShare.appendChild(createSvgIcon('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>', 14));
      const shareLbl = document.createElement('span');
      shareLbl.textContent = 'مشاركة';
      btnShare.appendChild(shareLbl);
      btnShare.addEventListener('click', async () => {
        if (navigator.share) {
          try {
            await navigator.share({ title: item.title || 'نص محفوظ', text: item.text });
            return;
          } catch (e) {
            if (e && e.name === 'AbortError') return;
          }
        }
        const ok = await copyTextToClipboard(item.text);
        showToast(ok ? 'تم النسخ للمشاركة' : 'المشاركة غير مدعومة في هذا المتصفح', ok ? 'success' : 'warning');
      });
      group.appendChild(btnShare);

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'act-btn act-btn-del';
      btnDel.setAttribute('aria-label', 'حذف المقتطف');
      btnDel.appendChild(createSvgIcon('<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>', 14));
      const delLbl = document.createElement('span');
      delLbl.textContent = 'حذف';
      btnDel.appendChild(delLbl);
      btnDel.addEventListener('click', () => deleteItem(item.id));

      actions.append(group, btnDel);
      card.appendChild(actions);

      itemsList.appendChild(card);
    });
  }

  function render() {
    renderFilters();
    renderList();
  }

  function deleteItem(id) {
    const idx = items.findIndex((i) => i.id === id);
    if (idx === -1) return;
    lastDeleted = { item: items[idx], index: idx };
    items.splice(idx, 1);
    expandedIds.delete(id);
    saveItems(items);
    render();
    showToast('تم حذف النص', 'warning', 'تراجع', () => {
      if (!lastDeleted) return;
      items.splice(Math.min(lastDeleted.index, items.length), 0, lastDeleted.item);
      saveItems(items);
      highlightId = lastDeleted.item.id;
      lastDeleted = null;
      render();
      setTimeout(() => { highlightId = null; }, 1600);
      showToast('تم استرجاع النص');
    });
  }

  // Edit Modal
  function openEditModal(id) {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    editingId = id;
    editTitle.value = item.title || '';
    editText.value = item.text;
    editCategory.value = CAT_LABELS[item.category] ? item.category : 'note';
    editPinned.checked = Boolean(item.pinned);
    editModal.classList.remove('hidden');
    setTimeout(() => editText.focus(), 50);
  }

  function closeEditModal() {
    editingId = null;
    editModal.classList.add('hidden');
  }

  btnCloseEdit.addEventListener('click', closeEditModal);
  btnCancelEdit.addEventListener('click', closeEditModal);
  editModal.addEventListener('click', (e) => {
    if (e.target === editModal) closeEditModal();
  });

  btnSaveEdit.addEventListener('click', () => {
    if (!editingId) return;
    const item = items.find((i) => i.id === editingId);
    if (!item) return;
    const newText = editText.value.replace(/\r\n/g, '\n').trim();
    if (!newText) {
      showToast('لا يمكن حفظ نص فارغ', 'warning');
      return;
    }
    item.title = editTitle.value.trim();
    item.text = newText;
    item.category = editCategory.value;
    item.pinned = editPinned.checked;
    item.updatedAt = Date.now();
    saveItems(items);
    highlightId = item.id;
    closeEditModal();
    render();
    setTimeout(() => { highlightId = null; }, 1600);
    showToast('تم حفظ التعديلات');
  });

  // Backup Modal
  function updateBackupStats() {
    bkCount.textContent = String(items.length);
    bkPinned.textContent = String(items.filter((i) => i.pinned).length);
    const bytes = new Blob([JSON.stringify(items)]).size;
    bkSize.textContent = (bytes / 1024).toFixed(1);
  }

  function openBackupModal() {
    updateBackupStats();
    clearStep1.classList.remove('hidden');
    clearStep2.classList.add('hidden');
    backupModal.classList.remove('hidden');
  }

  function closeBackupModal() {
    backupModal.classList.add('hidden');
  }

  btnOpenBackup.addEventListener('click', openBackupModal);
  btnCloseBackup.addEventListener('click', closeBackupModal);
  backupModal.addEventListener('click', (e) => {
    if (e.target === backupModal) closeBackupModal();
  });

  function downloadFile(filename, content, mimeType) {
    try {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    } catch (e) {
      return false;
    }
  }

  btnExportJson.addEventListener('click', () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const payload = JSON.stringify({ app: 'hafidhati', version: 1, exportedAt: new Date().toISOString(), items }, null, 2);
    const ok = downloadFile(`hafidhati-backup-${stamp}.json`, payload, 'application/json;charset=utf-8');
    showToast(ok ? 'تم تصدير النسخة الاحتياطية (JSON)' : 'تعذّر تنزيل الملف', ok ? 'success' : 'error');
  });

  btnExportTxt.addEventListener('click', () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const out = items.map((it, idx) => {
      const head = `#${idx + 1} [${CAT_LABELS[it.category] || 'ملاحظة'}]${it.pinned ? ' ★' : ''}${it.title ? ' - ' + it.title : ''}`;
      const date = new Date(it.createdAt).toLocaleString('ar');
      return `${head}\n${date}\n${it.text}\n`;
    }).join('\n------------------------------\n\n');
    const ok = downloadFile(`hafidhati-notes-${stamp}.txt`, out || 'لا توجد نصوص محفوظة.', 'text/plain;charset=utf-8');
    showToast(ok ? 'تم تصدير الملف النصي (TXT)' : 'تعذّر تنزيل الملف', ok ? 'success' : 'error');
  });

  importFile.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const incoming = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.items) ? parsed.items : null);
        if (!incoming) throw new Error('bad format');
        const existing = new Set(items.map((i) => i.text.trim()));
        let added = 0;
        incoming.forEach((raw) => {
          if (!raw || typeof raw.text !== 'string') return;
          const t = raw.text.trim();
          if (!t || existing.has(t)) return;
          existing.add(t);
          items.push({
            id: generateId(),
            title: typeof raw.title === 'string' ? raw.title.trim() : '',
            text: t,
            category: CAT_LABELS[raw.category] ? raw.category : detectCategory(t),
            pinned: Boolean(raw.pinned),
            createdAt: Number(raw.createdAt) || Date.now(),
            updatedAt: Number(raw.updatedAt) || Date.now(),
          });
          added++;
        });
        saveItems(items);
        updateBackupStats();
        render();
        showToast(added > 0 ? `تم استيراد ${added} مقتطف جديد` : 'كل المقتطفات موجودة بالفعل', added > 0 ? 'success' : 'warning');
      } catch (err) {
        showToast('ملف النسخة الاحتياطية غير صالح', 'error');
      } finally {
        importFile.value = '';
      }
    };
    reader.readAsText(file, 'utf-8');
  });

  btnClearAllAsk.addEventListener('click', () => {
    if (items.length === 0) {
      showToast('القائمة فارغة بالفعل', 'warning');
      return;
    }
    clearStep1.classList.add('hidden');
    clearStep2.classList.remove('hidden');
  });

  btnClearCancel.addEventListener('click', () => {
    clearStep2.classList.add('hidden');
    clearStep1.classList.remove('hidden');
  });

  btnClearConfirm.addEventListener('click', () => {
    items = [];
    expandedIds.clear();
    saveItems(items);
    updateBackupStats();
    clearStep2.classList.add('hidden');
    clearStep1.classList.remove('hidden');
    closeBackupModal();
    render();
    showToast('تم مسح جميع النصوص', 'warning');
  });

  // Guide Modal
  const openGuide = () => guideModal.classList.remove('hidden');
  const closeGuide = () => guideModal.classList.add('hidden');
  btnOpenGuide.addEventListener('click', openGuide);
  btnCloseGuide.addEventListener('click', closeGuide);
  btnOkGuide.addEventListener('click', closeGuide);
  guideModal.addEventListener('click', (e) => {
    if (e.target === guideModal) closeGuide();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!editModal.classList.contains('hidden')) closeEditModal();
      if (!backupModal.classList.contains('hidden')) closeBackupModal();
      if (!guideModal.classList.contains('hidden')) closeGuide();
    }
  });

  // Composer Events
  btnToggleTitle.addEventListener('click', () => {
    const isHidden = titleWrap.classList.toggle('hidden');
    btnToggleTitle.setAttribute('aria-expanded', String(!isHidden));
    if (!isHidden) noteTitle.focus();
  });

  btnDismissHint.addEventListener('click', hideHint);

  toggleAutoPaste.addEventListener('change', () => {
    meta.autoPaste = toggleAutoPaste.checked;
    saveMeta(meta);
    showToast(meta.autoPaste ? 'تم تفعيل الحفظ التلقائي عند اللصق' : 'تم إيقاف الحفظ التلقائي عند اللصق');
  });

  noteInput.addEventListener('input', () => {
    btnClearInput.classList.toggle('hidden', noteInput.value.length === 0);
    saveDraft(noteInput.value);
  });

  noteInput.addEventListener('paste', (e) => {
    if (!meta.autoPaste) return;
    const pasted = (e.clipboardData || window.clipboardData)?.getData('text');
    if (pasted && pasted.trim()) {
      e.preventDefault();
      if (addSnippet(pasted, noteTitle.value, noteCategory.value, 'paste')) {
        noteInput.value = '';
        noteTitle.value = '';
        noteCategory.value = 'auto';
        btnClearInput.classList.add('hidden');
        saveDraft('');
      }
    }
  });

  function handleManualSave() {
    if (addSnippet(noteInput.value, noteTitle.value, noteCategory.value, 'manual')) {
      noteInput.value = '';
      noteTitle.value = '';
      noteCategory.value = 'auto';
      btnClearInput.classList.add('hidden');
      saveDraft('');
    }
  }

  btnSaveManual.addEventListener('click', handleManualSave);
  noteInput.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleManualSave();
    }
  });

  btnClearInput.addEventListener('click', () => {
    noteInput.value = '';
    btnClearInput.classList.add('hidden');
    saveDraft('');
    noteInput.focus();
  });

  async function triggerPasteSave() {
    if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
      try {
        const text = await navigator.clipboard.readText();
        if (!text || !text.trim()) {
          showToast('الحافظة فارغة حاليًا — انسخ نصًا أولًا', 'warning');
          return;
        }
        if (addSnippet(text, noteTitle.value, noteCategory.value, 'paste')) {
          noteTitle.value = '';
          noteCategory.value = 'auto';
        }
        return;
      } catch (e) {}
    }
    noteInput.focus();
    showHint(
      meta.autoPaste
        ? 'اضغط مطولًا داخل المربع ثم اختر «لصق» وسيُحفظ النص تلقائيًا.'
        : 'الصق النص داخل المربع ثم اضغط «حفظ النص».'
    );
  }

  btnPasteSave.addEventListener('click', triggerPasteSave);

  // Search & Sort
  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    btnClearSearch.classList.toggle('hidden', !searchQuery);
    renderList();
  });

  btnClearSearch.addEventListener('click', () => {
    searchQuery = '';
    searchInput.value = '';
    btnClearSearch.classList.add('hidden');
    searchInput.focus();
    renderList();
  });

  sortSelect.addEventListener('change', () => {
    sortMode = sortSelect.value;
    renderList();
  });

  btnResetFilters.addEventListener('click', () => {
    activeFilter = 'all';
    searchQuery = '';
    searchInput.value = '';
    btnClearSearch.classList.add('hidden');
    render();
  });

  // PWA Install Prompt
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (!isStandalone) {
      installBanner.classList.remove('hidden');
      btnInstallFromGuide.classList.remove('hidden');
    }
  });

  async function runInstallPrompt() {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    try {
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        showToast('جارٍ تثبيت حافظتي على هاتفك!');
      }
    } catch (e) {}
    deferredPrompt = null;
    installBanner.classList.add('hidden');
    btnInstallFromGuide.classList.add('hidden');
  }

  btnInstallApp.addEventListener('click', runInstallPrompt);
  btnInstallFromGuide.addEventListener('click', runInstallPrompt);
  btnDismissInstall.addEventListener('click', () => installBanner.classList.add('hidden'));

  window.addEventListener('appinstalled', () => {
    installBanner.classList.add('hidden');
    btnInstallFromGuide.classList.add('hidden');
    showToast('تم تثبيت «حافظتي» بنجاح على جهازك!');
  });

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // Handle Web Share Target & Home-Screen Shortcuts
  function handleIncomingParams() {
    const params = new URLSearchParams(window.location.search);
    const sharedTitle = (params.get('title') || '').trim();
    const sharedText = (params.get('text') || '').trim();
    const sharedUrl = (params.get('url') || '').trim();
    const action = params.get('action');

    if (sharedText || sharedUrl || sharedTitle) {
      let combined = '';
      if (sharedText && sharedUrl && !sharedText.includes(sharedUrl)) {
        combined = `${sharedText}\n${sharedUrl}`;
      } else {
        combined = sharedText || sharedUrl || sharedTitle;
      }
      const titleToUse = sharedTitle && sharedTitle !== combined ? sharedTitle : '';
      addSnippet(combined, titleToUse, 'auto', 'share');
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (action === 'paste') {
      window.history.replaceState({}, document.title, window.location.pathname);
      setTimeout(() => {
        showHint('اضغط «لصق وحفظ مباشر» أو الصق داخل المربع لحفظ نصك فورًا.');
        noteInput.focus();
      }, 200);
    }
  }

  // First-run welcome examples
  if (!meta.hasSeeded && items.length === 0) {
    const now = Date.now();
    items = [
      {
        id: generateId(),
        title: 'مرحبًا بك في حافظتي',
        text: 'اضغط على «لصق وحفظ مباشر» لحفظ ما نسخته فورًا، أو حدّد أي نص في أي تطبيق أندرويد واختر «مشاركة ← حافظتي» ليُحفظ هنا مباشرة.',
        category: 'important',
        pinned: true,
        createdAt: now - 1000,
        updatedAt: now - 1000,
      },
    ];
    meta.hasSeeded = true;
    saveMeta(meta);
    saveItems(items);
  }

  // Boot
  applyTheme(meta.theme);
  updateOnlineStatus();
  toggleAutoPaste.checked = meta.autoPaste;
  if (!storageAvailable) storageBadge.classList.remove('hidden');
  const draft = loadDraft();
  if (draft) {
    noteInput.value = draft;
    btnClearInput.classList.remove('hidden');
  }
  render();
  handleIncomingParams();
})();

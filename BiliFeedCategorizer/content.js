(() => {
  const selector = '.bili-dyn-list__item > .bili-dyn-item';
  const states = new WeakMap();
  const pending = new Set();
  let config;
  let filter;
  let frame;
  let epoch = '';
  let preferenceChanged = false;
  let hideFolded = false;
  let hideChanged = false;

  function rememberSelection() {
    if (!epoch) return;
    // null is reserved for 未分类. Configured category IDs are always strings.
    const ids = Array.from(filter.selected, id => id === DynamicRules.unclassified ? null : id);
    chrome.runtime.sendMessage({ type: 'save-filter', epoch, ids }).catch(() => {});
  }
  function onSelectionChange() {
    applyFilter();
    rememberSelection();
  }

  function reveal(card) {
    const state = states.get(card);
    if (!state) return;
    state.revealed = true;
    state.style = null;
    CardAppearance.paint(card, null);
    const main = card.querySelector('.bili-dyn-item__main');
    if (!main) return;
    if (!main.hasAttribute('tabindex')) {
      main.tabIndex = -1;
      main.addEventListener('blur', () => main.removeAttribute('tabindex'), { once: true });
    }
    main.focus({ preventScroll: true });
  }

  function updateCard(card) {
    if (!card.isConnected || !card.matches(selector)) return false;
    const info = inspectDynamicCard(card);
    const old = states.get(card);
    const row = card.parentElement;
    const ready = info.author && card.querySelector('.bili-dyn-content');
    const hits = ready ? DynamicRules.classify(config, info) : [];
    const winner = hits[0];
    const samePost = old && old.author === info.author && old.content === info.content;
    const revealed = Boolean(!hideFolded && samePost && old.hits[0]?.id === winner?.id && old.revealed && winner?.style.fold);
    const style = revealed || (hideFolded && winner?.style.fold) ? null : winner?.style;
    const state = { ...info, hits, revealed, style, row };
    states.set(card, state);
    const missingButton = style?.fold && !card.querySelector(':scope > .dyn-lab-reveal');
    if (old?.style !== style || old?.row !== row || missingButton) {
      CardAppearance.paint(card, style, () => reveal(card));
    }
    return !old || old.row !== row || old.hits.length !== hits.length
      || hits.some((hit, i) => old.hits[i] !== hit);
  }

  function applyFilter() {
    const counts = new Map();
    const cards = document.querySelectorAll(selector);
    let shown = 0;
    let total = 0;
    for (const card of cards) {
      const hits = states.get(card)?.hits || [];
      // Appearance priority also decides whether the entire row is excluded.
      const excluded = hideFolded && hits[0]?.style.fold;
      const visible = !excluded && DynamicRules.visible(hits, filter.selected);
      card.parentElement.toggleAttribute('data-dyn-lab-hidden', !visible);
      if (excluded) continue;
      total++;
      if (visible) shown++;
      if (!hits.length) {
        const key = DynamicRules.unclassified;
        counts.set(key, (counts.get(key) || 0) + 1);
      }
      for (const hit of hits) counts.set(hit.id, (counts.get(hit.id) || 0) + 1);
    }
    filter.showCounts(total, shown, counts);
  }

  function scan() {
    document.querySelectorAll(selector).forEach(updateCard);
    applyFilter();
  }

  function configure(next) {
    config = next;
    const hasTags = config.types.some(type => type.style.tag && !type.style.fold && type.rules.length);
    document.documentElement.toggleAttribute('data-dyn-lab-tags', hasTags);
    const previousSize = filter.selected.size;
    filter.setTypes(config.types);
    if (filter.selected.size !== previousSize) rememberSelection();
    scan();
  }

  let removedCards = false;
  function flush() {
    frame = undefined;
    let refresh = removedCards;
    removedCards = false;
    for (const card of pending) {
      if (updateCard(card)) refresh = true;
    }
    pending.clear();
    if (refresh) applyFilter();
  }

  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.attributeName === 'class'
        && !/lottery|\breference\b|\bbili-dyn-card-live\b/.test(record.oldValue + ' ' + record.target.getAttribute('class'))) continue;
      const target = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
      const card = target?.closest(selector);
      if (card) {
        if (target === card || target.matches('.bili-dyn-item__main')
          || target.closest('.bili-dyn-content, .bili-dyn-item__header')) {
          pending.add(card);
        }
        continue;
      }
      if (record.type !== 'childList') continue;
      for (const node of record.addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        if (node.matches(selector)) pending.add(node);
        else node.querySelectorAll(selector).forEach(item => pending.add(item));
      }
      for (const node of record.removedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        if (node.matches('.bili-dyn-list__item, .bili-dyn-item') || node.querySelector(selector)) {
          removedCards = true;
          if (target.matches('.bili-dyn-list__item')) {
            target.removeAttribute('data-dyn-lab-hidden');
            target.style.removeProperty('--dyn-lab-border-width');
            const replacement = target.querySelector(selector);
            if (replacement) pending.add(replacement);
          }
        }
      }
    }
    if (!frame && (pending.size || removedCards)) frame = requestAnimationFrame(flush);
  });

  function start(next, ids = []) {
    if (!filter) {
      filter = createDynamicFilter(onSelectionChange);
      for (const id of ids) filter.selected.add(id === null ? DynamicRules.unclassified : id);
      observer.observe(document.body, {
        subtree: true, childList: true, characterData: true,
        attributes: true, attributeOldValue: true, attributeFilter: ['href', 'title', 'alt', 'class']
      });
    }
    configure(next);
  }

  let currentConfig;
  let ready = false;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.retainDynamicFilter) {
      preferenceChanged = true;
      epoch = changes.retainDynamicFilter.newValue || '';
      if (filter && epoch) rememberSelection();
      if (!epoch) chrome.runtime.sendMessage({ type: 'save-filter', ids: [] }).catch(() => {});
    }
    if (changes.hideFolded) {
      hideChanged = true;
      hideFolded = changes.hideFolded.newValue === true;
      if (ready && !Object.hasOwn(changes, DynamicRules.key)) scan();
    }
    if (!Object.hasOwn(changes, DynamicRules.key)) return;
    const saved = changes[DynamicRules.key].newValue;
    currentConfig = saved === undefined ? DynamicRules.defaults() : DynamicRules.validate(saved);
    if (ready) start(currentConfig);
  });

  async function initialSelection() {
    try {
      const prefs = await chrome.storage.local.get(['retainDynamicFilter', 'hideFolded']);
      if (!hideChanged) hideFolded = prefs.hideFolded === true;
      if (!preferenceChanged) epoch = prefs.retainDynamicFilter || '';
      if (!epoch) return [];
      const saved = await chrome.runtime.sendMessage({ type: 'load-filter' });
      if (epoch && saved?.epoch === epoch && Array.isArray(saved.ids)) return saved.ids;
    } catch (error) {
      console.warn('动态筛选恢复失败', error);
    }
    return [];
  }
  const initialConfig = DynamicRules.load().catch(error => {
    console.error('动态分类配置读取失败', error);
    return { version: 2, types: [] };
  });
  Promise.all([initialConfig, initialSelection()]).then(([next, ids]) => {
    ready = true;
    start(currentConfig || next, epoch ? ids : []);
  });
})();

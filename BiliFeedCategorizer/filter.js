function createDynamicFilter(onSelect) {
  const host = document.createElement('div');
  host.id = 'dyn-lab-filter';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `
    <style>
      :host { all:initial; position:fixed; bottom:22px; left:20px; z-index:10000;
        font:14px/1.5 "Microsoft YaHei",sans-serif; color:#18191c; }
      * { box-sizing:border-box; }
      button { display:flex; align-items:center; justify-content:center; gap:7px; font:inherit;
        background:white; border:1px solid #e3e5e7; padding:9px 15px; color:inherit; cursor:pointer; border-radius:10px; }
      button:hover { color:#00aeec; border-color:#00aeec; }
      #trigger { border-radius:22px; box-shadow:0 2px 8px #0000000d; }
      #trigger svg { color:#00aeec; }
      #trigger.active { background:#00aeec; color:white; border-color:#00aeec; }
      #trigger.active svg { color:white; }
      section { position:absolute; bottom:50px; width:min(248px,88vw); background:white;
        border:1px solid #e3e5e7; box-shadow:0 5px 18px #00000014; padding:14px 10px 10px;
        border-radius:14px; max-height:calc(100vh - 90px); overflow:auto; }
      header, label { display:flex; align-items:center; gap:9px; padding:8px 10px; }
      header { justify-content:space-between; padding-top:0; }
      small, output { color:#9499a0; font-size:12px; font-variant-numeric:tabular-nums; }
      label { cursor:pointer; border-radius:8px; overflow-wrap:anywhere; }
      label:hover { background:#f6f7f8; }
      label:has(:checked) { background:#eaf8fe; color:#008fca; }
      input { margin:0; width:16px; height:16px; flex:none; accent-color:#00aeec; }
      output { margin-left:auto; }
      #list, footer { margin-top:7px; padding-top:7px; border-top:1px solid #e3e5e7; }
      #list { max-height:min(44vh,340px); overflow:auto; }
      #settings { color:#00aeec; width:100%; border:none; padding:7px; }
      #settings:hover { background:#eaf8fe; }
      p { margin:8px; color:#61666d; font-size:13px; }
      #error { color:#c23d59; }
    </style>
    <button id="trigger" type="button" aria-controls="panel" aria-expanded="false">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 5h18M6 12h12M10 19h4"/></svg>
      <span>动态筛选</span>
    </button>
    <section id="panel" hidden>
      <header><strong>动态筛选</strong><small id="summary"></small></header>
      <label><input type="checkbox" id="all" checked>全部显示<output></output></label>
      <div id="list"></div>
      <p id="empty" hidden>已加载的动态中暂无匹配项</p>
      <footer>
        <button id="settings" type="button">分类面板
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M6 3H2v11h11v-4M8 2h6v6M14 2 7 9"/></svg>
        </button>
        <p id="error" role="alert" hidden>打开失败，请刷新动态页后重试。</p>
      </footer>
    </section>`;
  document.body.append(host);
  const button = root.querySelector('#trigger');
  const panel = root.querySelector('section');
  const all = root.querySelector('#all');
  const list = root.querySelector('#list');
  const selected = new Set();
  const items = new Map();

  function toggle(open) {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  }

  function reflect() {
    const active = selected.size > 0;
    all.checked = !active;
    for (const [id, entry] of items) entry.input.checked = selected.has(id);
    button.classList.toggle('active', active);
    button.querySelector('span').textContent = active ? '筛选生效中' : '动态筛选';
  }

  function setTypes(types) {
    items.clear();
    list.replaceChildren();
    const uncategorized = { id: DynamicRules.unclassified, name: '未分类' };
    for (const type of [...types, uncategorized]) {
      if (type.showInFilter === false) continue;
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox';
      const count = document.createElement('output');
      input.addEventListener('change', () => {
        if (input.checked) selected.add(type.id);
        else selected.delete(type.id);
        reflect();
        onSelect();
      });
      label.append(input, type.name, count);
      list.append(label);
      items.set(type.id, { input, count });
    }
    for (const id of selected) if (!items.has(id)) selected.delete(id);
    reflect();
  }

  function showCounts(total, shown, counts) {
    root.querySelector('#summary').textContent = '显示 ' + shown + ' / ' + total;
    root.querySelector('output').textContent = total;
    root.querySelector('#empty').hidden = !selected.size || shown > 0;
    for (const [id, entry] of items) entry.count.textContent = counts.get(id) || 0;
  }

  root.querySelector('#settings').addEventListener('click', async () => {
    const error = root.querySelector('#error');
    error.hidden = true;
    try {
      const opened = await chrome.runtime.sendMessage({ type: 'open-classification' });
      if (opened) toggle(false);
      else error.hidden = false;
    } catch {
      error.hidden = false;
    }
  });

  all.addEventListener('change', () => {
    selected.clear();
    reflect();
    onSelect();
  });
  button.addEventListener('click', () => toggle(panel.hidden));
  document.addEventListener('pointerdown', event => {
    if (!panel.hidden && !event.composedPath().includes(host)) toggle(false);
  }, true);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) {
      toggle(false);
      button.focus();
    }
  });
  return { setTypes, showCounts, selected };
}

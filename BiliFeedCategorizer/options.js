const $ = selector => document.querySelector(selector);
const icons = {
  eye: 'M2 12Q6 5 12 5T22 12Q18 19 12 19T2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  hidden: 'M3 3l18 18M9 5.5Q17 3 22 12Q21 14 19 16M5 8Q3 10 2 12Q7 21 15 18.5M9 10a3.3 3.3 0 0 0 5 5',
  gear: 'M9.4 3.9 10 2h4l.6 1.9 2.1 1.2 2-.4 2 3.5-1.4 1.6v2.4l1.4 1.6-2 3.5-2-.4-2.1 1.2L14 20h-4l-.6-1.9-2.1-1.2-2 .4-2-3.5 1.4-1.6V9.8L3.3 8.2l2-3.5 2 .4zM15.2 11a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 1 1 6.4 0',
  external: 'M14 4h6v6M20 4 10 14M10 5H4v15h15v-6',
  share: 'M13 4l8 7-8 7v-4c-6 0-8 2-10 6 0-8 4-12 10-12z',
  comment: 'M6 18H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H12l-4 3v-3zM8 11h.1M12 11h.1M16 11h.1',
  like: 'M3 10h4v10H3zM7 10c3-2 4-4 5-8 4 0 3 4 2 7h5a2 2 0 0 1 2 2l-2 8a2 2 0 0 1-2 1H7',
  upload: 'M3 15v5h18v-5M12 16V3M6 9l6-6 6 6',
  download: 'M3 15v5h18v-5M12 3v13M6 10l6 6 6-6',
  check: 'M4 12l5 5L20 6',
  plus: 'M12 5v14M5 12h14',
  pencil: 'M4 16L17 3l4 4L8 20l-5 1z M14 6l4 4',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
  grip: 'M8 5v1M16 5v1M8 11v1M16 11v1M8 17v1M16 17v1',
  chevron: 'M6 9l6 6 6-6',
  close: 'M6 6l12 12M6 18L18 6',
  tag: 'M3 3h9l10 10-9 9L3 12z M8 8h.1',
  border: 'M4 4h16v16H4z',
  fill: 'M4 14l10-10 7 7-10 10z M8 2l8 8M5 14h12M20 17v2',
  mask: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 3v18M15 5v14M18 7v10',
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', icons[name]);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', name === 'grip' ? '3' : '1.8');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}
for (const node of document.querySelectorAll('[data-icon]')) node.prepend(icon(node.dataset.icon));

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function button(text, symbol, handler, className = '') {
  const node = el('button', className, text);
  node.type = 'button';
  node.prepend(icon(symbol));
  node.addEventListener('click', handler);
  return node;
}
function select(label, choices, current, change) {
  const node = el('select');
  node.setAttribute('aria-label', label);
  for (const [value, text] of Object.entries(choices)) node.add(new Option(text, value));
  node.value = current;
  node.addEventListener('change', () => change(node.value));
  return node;
}
function confirmAction(title, message, action) {
  const dialog = $('#confirm');
  $('#dialog-title').textContent = title;
  $('#dialog-message').textContent = message;
  $('#accept').textContent = action;
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true });
  });
}

let config;
let saved;
let current;
let openRule = -1;
let dragging;
let conflict = false;
let saving = false;
const statusLine = $('#status');

function message(text = '') {
  $('#message').hidden = !text;
  $('#message').textContent = text;
}
function dirty() {
  return config && JSON.stringify(config) !== saved;
}
function edited() {
  const changed = dirty();
  $('#save').disabled = !changed || saving;
  statusLine.textContent = changed ? '有未保存的修改' : '已保存';
  if (!conflict) message();
}
// Switches save immediately without committing any unfinished rule edits.
const switches = {
  retainDynamicFilter: $('#retain-filter'),
  hideFolded: $('#hide-folded')
};
const prefError = $('#preference-error');
const revisions = { retainDynamicFilter: 0, hideFolded: 0 };
function syncPreference(key, value) {
  switches[key].checked = Boolean(value);
  if (key === 'hideFolded' && current?.style.fold) preview();
}
async function readPreferences() {
  const snapshot = { ...revisions };
  prefError.hidden = true;
  try {
    const prefs = await chrome.storage.local.get(Object.keys(switches));
    for (const key of Object.keys(switches)) {
      if (snapshot[key] === revisions[key]) {
        syncPreference(key, prefs[key]);
        switches[key].disabled = false;
      }
    }
  } catch {
    prefError.textContent = '读取设置失败，请重新打开设置。';
    prefError.hidden = false;
  }
}
$('#preferences').onclick = () => {
  $('#settings-dialog').showModal();
  return readPreferences();
};
for (const [key, toggle] of Object.entries(switches)) {
  toggle.onchange = async () => {
    const checked = toggle.checked;
    revisions[key]++;
    toggle.disabled = true;
    prefError.hidden = true;
    try {
      const value = key === 'retainDynamicFilter' && checked ? crypto.randomUUID() : checked;
      await chrome.storage.local.set({ [key]: value });
    } catch {
      syncPreference(key, !checked);
      prefError.textContent = '设置保存失败，请重试。';
      prefError.hidden = false;
    } finally {
      toggle.disabled = false;
    }
  };
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  for (const key of Object.keys(switches)) {
    if (!changes[key]) continue;
    revisions[key]++;
    syncPreference(key, changes[key].newValue);
    switches[key].disabled = false;
  }
});
readPreferences();

function move(type, index) {
  const from = config.types.indexOf(type);
  if (from < 0 || index < 0 || index >= config.types.length || from === index) return;
  config.types.splice(from, 1);
  config.types.splice(index, 0, type);
  render();
}
function renderCategories() {
  const list = $('#categories');
  list.replaceChildren();
  config.types.forEach((type, i) => {
    const row = el('div', 'category');
    row.draggable = true;
    row.classList.toggle('selected', type === current);
    const choose = el('button', 'type-name', type.name || '未命名');
    choose.type = 'button';
    choose.addEventListener('click', () => {
      current = type;
      openRule = -1;
      render();
    });
    choose.setAttribute('aria-current', String(type === current));
    choose.setAttribute('aria-keyshortcuts', 'Alt+ArrowUp Alt+ArrowDown');
    choose.addEventListener('keydown', event => {
      if (!event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      move(type, i + (event.key === 'ArrowUp' ? -1 : 1));
      list.querySelectorAll('.type-name')[config.types.indexOf(type)].focus();
    });
    const handle = el('span', 'handle');
    handle.title = '上下拖动修改优先级';
    handle.append(icon('grip'));
    const visibility = button('', 'eye', () => {
      type.showInFilter = !type.showInFilter;
      reflectVisibility();
      edited();
    }, 'visibility icon');
    visibility.title = '是否在筛选中显示该分类';
    visibility.setAttribute('aria-label', visibility.title + '（' + (type.name || '未命名') + '）');
    function reflectVisibility() {
      visibility.replaceChildren(icon(type.showInFilter ? 'eye' : 'hidden'));
      visibility.setAttribute('aria-pressed', String(type.showInFilter));
    }
    reflectVisibility();
    row.append(handle, choose, visibility);
    row.addEventListener('dragstart', event => {
      dragging = type;
      row.classList.add('dragging');
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', type.id);
    });
    row.addEventListener('dragover', event => {
      if (!dragging || dragging === type) return;
      event.preventDefault();
      row.classList.toggle('below', config.types.indexOf(dragging) < i);
      row.classList.add('over');
    });
    row.addEventListener('dragleave', () => row.classList.remove('over'));
    row.addEventListener('drop', event => {
      event.preventDefault();
      row.classList.remove('over');
      move(dragging, i);
      dragging = null;
    });
    row.addEventListener('dragend', () => {
      dragging = null;
      row.classList.remove('dragging');
      list.querySelectorAll('.over').forEach(node => node.classList.remove('over'));
    });
    list.append(row);
  });
}

function newType() {
  let n = config.types.length + 1;
  while (config.types.some(t => t.name.trim() === '类型 ' + n)) n++;
  current = DynamicRules.category(crypto.randomUUID(), '类型 ' + n);
  config.types.push(current);
  openRule = -1;
  render();
  $('#name').select();
  $('#categories').lastElementChild.scrollIntoView({ block: 'nearest' });
}
$('#add').onclick = $('#first').onclick = newType;
function measureName() {
  $('#name-measure').textContent = current.name || $('#name').placeholder;
  $('#name').title = current.name;
}
$('#name').oninput = event => {
  current.name = event.target.value;
  measureName();
  updateAppearanceTitle();
  renderCategories();
  edited();
};
$('#remove').onclick = async () => {
  if (!await confirmAction('删除类型？', '将移除“' + current.name + '”及其中的全部规则。保存后生效。', '删除类型')) return;
  const index = config.types.indexOf(current);
  config.types.splice(index, 1);
  current = config.types[index] || config.types.at(-1);
  openRule = -1;
  render();
};

function operators(field) {
  if (field === 'content') return ['包含', '不包含'];
  if (field === 'promotion' || field === 'lottery') return ['有', '无'];
  return ['是', '不是'];
}

function summarize(node, rule) {
  node.replaceChildren();
  rule.forEach((part, i) => {
    if (i) node.append(el('span', 'conjunction ' + part.join, part.join === 'and' ? '且' : '或'));
    const term = el('span', 'term');
    const operator = operators(part.field)[Number(part.not)];
    if (part.field === 'promotion' || part.field === 'lottery') {
      const label = part.field === 'lottery' && part.value !== 'any'
        ? DynamicRules.sources[part.value] : DynamicRules.fields[part.field];
      term.append(el('small', '', operator), label);
    } else {
      const prefix = DynamicRules.fields[part.field] + (operator === '是' ? '' : operator);
      const values = part.value.map(v => part.field === 'kind' ? DynamicRules.kinds[v] : v.trim() || '待填写');
      term.append(el('small', '', prefix), values.join('、') || '待选择');
    }
    node.append(term);
  });
}

function textValues(part, update) {
  const area = el('div', 'value text-values');
  const list = el('div', 'value-list');
  const title = part.field === 'author' ? 'UP 主' : '关键词';
  function draw(focusIndex) {
    list.replaceChildren();
    part.value.forEach((value, i) => {
      const item = el('div', 'value-item');
      const input = el('input');
      input.type = 'text';
      input.placeholder = part.field === 'author' ? '完整昵称' : '关键词';
      input.setAttribute('aria-label', title + ' ' + (i + 1));
      input.maxLength = 500;
      input.value = value;
      input.oninput = () => {
        part.value[i] = input.value;
        update();
      };
      item.append(input);
      if (part.value.length > 1) {
        const remove = button('', 'close', () => {
          part.value.splice(i, 1);
          draw(Math.min(i, part.value.length - 1));
          update();
        }, 'remove-value danger');
        remove.title = '删除第 ' + (i + 1) + ' 个' + title;
        remove.setAttribute('aria-label', remove.title);
        item.append(remove);
        if (i < part.value.length - 1) item.append(el('span', 'delimiter', '、'));
      }
      list.append(item);
      if (focusIndex === i) input.focus();
    });
  }
  const add = button('', 'plus', () => {
    part.value.push('');
    draw(part.value.length - 1);
    update();
  }, 'add-value');
  add.title = '添加' + title + '（任一项匹配即可）';
  add.setAttribute('aria-label', '添加' + title);
  area.append(list, add);
  draw();
  return area;
}

function kindOptions(part, update) {
  const group = el('div', 'value kind-options');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', '动态类型，可多选');
  for (const [value, name] of Object.entries(DynamicRules.kinds)) {
    const label = el('label');
    const input = el('input');
    input.type = 'checkbox';
    input.value = value;
    input.checked = part.value.includes(value);
    input.onchange = () => {
      part.value = Array.from(group.querySelectorAll('input')).filter(n => n.checked).map(n => n.value);
      update();
    };
    label.append(input, name);
    group.append(label);
  }
  return group;
}

function renderCondition(body, rule, part, index, summary) {
  function update() {
    summarize(summary, rule);
    edited();
  }
  if (index) {
    const join = select('连接关系', { and: '且', or: '或' }, part.join, value => {
      part.join = value;
      join.className = 'join ' + value;
      update();
    });
    join.className = 'join ' + part.join;
    body.append(join);
  }
  const line = el('div', 'condition');
  line.append(select('判断字段', DynamicRules.fields, part.field, field => {
    Object.assign(part, DynamicRules.condition(field, '', part.join));
    renderRules();
    edited();
  }));
  line.append(select('判断方式', operators(part.field), Number(part.not), value => {
    part.not = value === '1';
    update();
  }));
  if (part.field === 'kind') {
    line.append(kindOptions(part, update));
  } else if (part.field === 'lottery') {
    const source = select('互动抽奖类型', DynamicRules.sources, part.value, value => {
      part.value = value;
      update();
    });
    source.className = 'value lottery-source';
    line.append(source);
  } else if (part.field !== 'promotion') {
    line.append(textValues(part, update));
  }
  if (rule.length > 1) {
    const remove = button('', 'close', () => {
      rule.splice(index, 1);
      rule[0].join = 'and';
      renderRules();
      edited();
    }, 'danger icon');
    remove.setAttribute('aria-label', '删除条件');
    remove.title = '删除条件';
    line.append(remove);
  }
  body.append(line);
}

function renderRules() {
  const list = $('#rules');
  list.replaceChildren();
  if (!current.rules.length) list.append(el('li', 'no-rules', '还没有规则。添加后才会匹配动态。'));
  current.rules.forEach((rule, i) => {
    const open = i === openRule;
    const row = el('li', open ? 'rule open' : 'rule');
    const toggle = button('', 'chevron', () => {
      openRule = open ? -1 : i;
      renderRules();
    }, 'rule-summary');
    toggle.setAttribute('aria-expanded', String(open));
    const summary = el('span', 'parts');
    summarize(summary, rule);
    toggle.prepend(el('span', 'rule-index', '规则 ' + (i + 1)), summary);
    row.append(toggle);
    list.append(row);
    if (!open) return;
    const body = el('div', 'rule-body');
    rule.forEach((part, index) => renderCondition(body, rule, part, index, summary));
    const controls = el('div', 'rule-footer');
    controls.append(button('添加且/或条件', 'plus', () => {
      rule.push(DynamicRules.condition());
      renderRules();
      edited();
      const conditions = document.querySelectorAll('#rules .open .condition');
      conditions[conditions.length - 1]?.querySelector('select')?.focus();
    }), button('删除规则', 'trash', () => {
      current.rules.splice(i, 1);
      openRule = -1;
      render();
    }, 'danger'));
    body.append(controls);
    row.append(body);
  });
}
$('#add-rule').onclick = () => {
  openRule = current.rules.length;
  current.rules.push([DynamicRules.condition()]);
  render();
  $('#rules .open input')?.focus();
};

const parameters = {
  tag: [['tagColor', '标签颜色', 'color'], ['tagText', '文字', 'text']],
  border: [['borderColor', '描边颜色', 'color'], ['borderWidth', '宽度', 'range', 1, 12, 'px']],
  fill: [['fillColor', '背景颜色', 'color']],
  mask: [['maskColor', '遮罩颜色', 'color'], ['transparency', '不透明度', 'range', 0, 100, '%']]
};
function preview() {
  const hidden = current.style.fold && switches.hideFolded.checked;
  $('#hidden-preview').hidden = !hidden;
  $('.preview').hidden = hidden;
  const sample = $('#sample');
  CardAppearance.paint(sample, current.style, () => {
    CardAppearance.paint(sample, null);
  });
}
function updateAppearanceTitle() {
  $('#appearance-title').textContent = (current.name.trim() || '未命名') + ' 卡片外观';
}
function renderStyles() {
  updateAppearanceTitle();
  const style = current.style;
  $('#mode').value = style.fold ? 'fold' : 'normal';
  const container = $('#styles');
  container.hidden = style.fold;
  container.replaceChildren();
  for (const [key, title] of Object.entries(CardAppearance.effects)) {
    const effect = el('div', 'effect');
    const line = el('div', 'setting');
    const label = el('label', '', title);
    label.prepend(icon(key));
    const toggle = el('input');
    toggle.type = 'checkbox';
    toggle.setAttribute('role', 'switch');
    toggle.id = 'enable-' + key;
    label.htmlFor = toggle.id;
    toggle.checked = style[key];
    toggle.onchange = () => {
      style[key] = toggle.checked;
      renderStyles();
      edited();
      $('#' + toggle.id).focus({ preventScroll: true });
    };
    line.append(label, toggle);
    effect.append(line);
    container.append(effect);
    if (!style[key]) continue;
    for (const [prop, name, type, min, max, unit] of parameters[key]) {
      if (type === 'color') {
        effect.append(ColorEditor.mount(name, style[prop], hex => {
          style[prop] = hex;
          preview();
          edited();
        }));
        continue;
      }
      const parameter = el('label', 'parameter', name);
      const input = el('input');
      input.type = type;
      if (type === 'range') {
        input.min = min;
        input.max = max;
      } else if (type === 'text') {
        input.maxLength = 24;
        input.placeholder = '可添加备注';
      }
      // Keep v1 configuration files compatible while the slider shows opacity.
      const opacity = prop === 'transparency';
      input.value = opacity ? 100 - style[prop] : style[prop];
      const output = el('output');
      parameter.append(input);
      if (unit) {
        output.textContent = input.value + unit;
        parameter.append(output);
      }
      input.oninput = () => {
        const value = type === 'range' ? input.valueAsNumber : input.value;
        style[prop] = opacity ? 100 - value : value;
        if (unit) output.textContent = input.value + unit;
        preview();
        edited();
      };
      effect.append(parameter);
    }
  }
  preview();
}
$('#mode').onchange = event => {
  current.style.fold = event.target.value === 'fold';
  renderStyles();
  edited();
};

function render() {
  renderCategories();
  $('#editor').hidden = $('#design').hidden = !current;
  $('#empty').hidden = Boolean(current);
  if (current) {
    $('#name').value = current.name;
    measureName();
    renderRules();
    renderStyles();
  }
  edited();
}

function replaceDraft(next) {
  config = next;
  current = config.types[0];
  openRule = -1;
  render();
}
function setBusy(value) {
  $('main').inert = value;
  $('.actions').inert = value;
}

$('#save').onclick = async () => {
  if (saving) return;
  try {
    const next = DynamicRules.validate(config);
    saving = true;
    setBusy(true);
    statusLine.textContent = '正在保存…';
    await navigator.locks.request(DynamicRules.key, async () => {
      const latest = await DynamicRules.load();
      if (JSON.stringify(latest) !== saved && !await confirmAction(
        '其他窗口已更新配置', '继续保存会覆盖其他窗口的修改。也可以先取消并导出当前草稿。', '覆盖保存')) {
        conflict = true;
        return;
      }
      await chrome.storage.local.set({ [DynamicRules.key]: next });
      saved = JSON.stringify(next);
      conflict = false;
      const id = current?.id;
      config = next;
      current = config.types.find(type => type.id === id);
      render();
    });
  } catch (error) {
    statusLine.textContent = '未保存';
    message(error.message);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } finally {
    saving = false;
    setBusy(false);
    $('#save').disabled = !dirty();
    if (conflict) statusLine.textContent = '另一个窗口已修改';
    else if (!dirty()) statusLine.textContent = '已保存';
  }
};

$('#export').onclick = () => {
  try {
    const data = DynamicRules.validate(config);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const link = el('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'BiliFeedCategorizer-Rules.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    if (!conflict) message();
  } catch (error) {
    message(error.message);
    window.scrollTo(0, 0);
  }
};
$('#import').onclick = () => $('#file').click();
$('#file').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 10 * 1024 * 1024) throw new Error('配置文件超过 10 MB，请检查文件。');
    const next = DynamicRules.validate(JSON.parse((await file.text()).replace(/^\uFEFF/, '')));
    if (await confirmAction('导入 ' + next.types.length + ' 个类型？',
      '将替换当前编辑内容，包括未保存的修改。点击“保存设置”后才会应用到动态页。', '导入配置')) {
      replaceDraft(next);
    }
  } catch (error) {
    message(error instanceof SyntaxError ? 'JSON 格式有误，请检查文件。' : error.message);
    window.scrollTo(0, 0);
  }
};
window.addEventListener('beforeunload', event => {
  if (dirty()) {
    event.preventDefault();
    event.returnValue = true;
  }
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (saving || area !== 'local' || !Object.hasOwn(changes, DynamicRules.key)) return;
  const data = changes[DynamicRules.key].newValue;
  const latest = data === undefined ? DynamicRules.defaults() : DynamicRules.validate(data);
  if (JSON.stringify(latest) === saved) return;
  if (dirty()) {
    conflict = true;
    message('其他窗口已更新设置。你可以先导出草稿，再刷新本页读取最新设置。');
    return;
  }
  saved = JSON.stringify(latest);
  replaceDraft(latest);
});

setBusy(true);
DynamicRules.load().then(next => {
  saved = JSON.stringify(next);
  replaceDraft(next);
  setBusy(false);
}).catch(error => {
  statusLine.textContent = '读取失败';
  message('无法读取配置。' + error.message);
});

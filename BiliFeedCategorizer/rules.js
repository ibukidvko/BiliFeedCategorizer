const DynamicRules = (() => {
  const key = 'dynamicCategories';
  const unclassified = Symbol('未分类');
  const kinds = { video: '视频', image: '图文', forward: '转发', text: '纯文字', live: '直播', other: '其他' };
  const fields = { author: 'UP 主', kind: '动态类型', content: '内容', promotion: '广告推广', lottery: '互动抽奖' };
  const sources = { any: '不限类型', original: 'UP 主发布互动抽奖', forward: '用户转发互动抽奖' };
  const multi = new Set(['author', 'content', 'kind']);
  const baseStyle = {
    fold: false, tag: false, tagColor: '#afe2ff', tagText: '',
    border: false, borderColor: '#59afe0', borderWidth: 4,
    fill: false, fillColor: '#fff0f5',
    mask: false, maskColor: '#dce0e5', transparency: 50
  };

  function condition(field = 'author', value = '', join = 'and') {
    if (field === 'lottery' && !value) value = 'any';
    if (field === 'kind' && !value) value = 'video';
    if (multi.has(field) && !Array.isArray(value)) value = [value];
    return { field, value, join, not: false };
  }

  function category(id, name, style = {}, rules = [], showInFilter = true) {
    return { id, name, showInFilter, style: { ...baseStyle, ...style }, rules };
  }

  function defaults() {
    return { version: 2, types: [] };
  }

  function test(part, info) {
    let result;
    switch (part.field) {
      case 'author':
        if (!info.author) return false;
        result = part.value.includes(info.author);
        break;
      case 'content':
        result = part.value.some(keyword => info.content.includes(keyword));
        break;
      case 'kind':
        if (info.kind === 'unknown') return false;
        result = part.value.includes(info.kind);
        break;
      case 'lottery':
        result = Boolean(info.lottery) && (part.value === 'any' || part.value === info.lottery);
        break;
      case 'promotion':
        result = info.evidence.length > 0;
        break;
    }
    return part.not ? !result : result;
  }

  // Each OR starts a new conjunction. A completed true group wins immediately.
  function matches(rule, info) {
    if (!rule.length) return false;
    let group = test(rule[0], info);
    for (let i = 1; i < rule.length; i++) {
      const part = rule[i];
      if (part.join === 'or') {
        if (group) return true;
        group = test(part, info);
      } else {
        group = group && test(part, info);
      }
    }
    return group;
  }

  function classify(config, info) {
    return config.types.filter(type => type.rules.some(rule => matches(rule, info)));
  }

  function visible(hits, selected) {
    if (!selected.size) return true;
    if (!hits.length) return selected.has(unclassified);
    return hits.some(type => selected.has(type.id));
  }

  function validate(config) {
    function check(valid, message) {
      if (!valid) throw new Error(message);
    }
    check([1, 2].includes(config?.version) && Array.isArray(config.types), '请选择本扩展导出的JSON 配置。');
    const ids = new Set();
    const names = new Set();
    const types = config.types.map((type, index) => {
      const position = '第 ' + (index + 1) + ' 个类型';
      check(typeof type?.id === 'string' && /^[\w-]{1,100}$/.test(type.id) && !ids.has(type.id),
        position + '的标识无效或重复。');
      ids.add(type.id);
      check(typeof type.name === 'string' && type.name.trim() && type.name.length <= 50,
        position + '需要填写名称，最多 50 个字符。');
      const name = type.name.trim();
      check(!names.has(name), '类型名称重复，请修改“' + name + '”。');
      names.add(name);
      const style = {};
      for (const [prop, fallback] of Object.entries(baseStyle)) {
        const value = type.style?.[prop];
        check(typeof value === typeof fallback, name + ' 的样式设置不完整。');
        if (prop.endsWith('Color')) {
          check(/^#[0-9a-f]{6}$/i.test(value), name + ' 的颜色格式有误。');
        }
        style[prop] = value;
      }
      check(Number.isInteger(style.borderWidth) && style.borderWidth >= 1 && style.borderWidth <= 12,
        name + ' 的描边宽度应在 1–12 px 之间。');
      check(Number.isInteger(style.transparency) && style.transparency >= 0 && style.transparency <= 100,
        name + ' 的不透明度应在 0–100% 之间。');
      check(style.tagText.length <= 24, name + ' 的标签文字过长。');
      check(Array.isArray(type.rules), name + ' 缺少规则列表。');
      const rules = type.rules.map((rule, i) => {
        const location = name + ' 的第 ' + (i + 1) + ' 条规则';
        check(Array.isArray(rule) && rule.length, location + '缺少条件。');
        const parts = rule.map((part, j) => {
          const error = location + '，请检查第 ' + (j + 1) + ' 个条件。';
          check(typeof part?.field === 'string' && Object.hasOwn(fields, part.field)
            && typeof part.not === 'boolean' && ['and', 'or'].includes(part.join), error);
          let value = part.value;
          if (multi.has(part.field)) {
            if (config.version === 1) {
              check(typeof value === 'string', error);
              value = [value];
            }
            check(Array.isArray(value) && value.length, part.field === 'kind'
              ? location + '的第 ' + (j + 1) + ' 个条件，请至少勾选一种动态类型。' : error);
            value = value.map((entry, n) => {
              check(typeof entry === 'string' && entry.trim() && entry.trim().length <= 500,
                location + '，请检查第 ' + (j + 1) + ' 个条件的第 ' + (n + 1) + ' 项。');
              if (part.field === 'kind') check(Object.hasOwn(kinds, entry.trim()), error);
              return entry.trim();
            });
            value = [...new Set(value)];
          } else if (part.field === 'lottery') {
            check(typeof value === 'string' && Object.hasOwn(sources, value), error);
          } else {
            check(value === '', error);
          }
          return { field: part.field, value, join: j ? part.join : 'and', not: part.not };
        });
        // Compress only standalone positive OR lists. A OR B AND C must keep its grouping.
        if (config.version === 1 && parts.length > 1 && multi.has(parts[0].field)
          && parts.every((p, j) => p.field === parts[0].field && !p.not && (!j || p.join === 'or'))) {
          return [condition(parts[0].field, [...new Set(parts.flatMap(p => p.value))])];
        }
        return parts;
      });
      check(type.showInFilter === undefined || typeof type.showInFilter === 'boolean',
        name + ' 的筛选显示设置无效。');
      return category(type.id, name, style, rules, type.showInFilter);
    });
    return { version: 2, types };
  }

  async function load() {
    const stored = await chrome.storage.local.get(key);
    return stored[key] === undefined ? defaults() : validate(stored[key]);
  }

  return { key, unclassified, fields, kinds, sources, defaults, condition, category, classify, visible, validate, load };
})();

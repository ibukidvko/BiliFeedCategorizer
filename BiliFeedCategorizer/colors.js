// A local hue strip and saturation/value plane keep the editor in HEX mode.
const ColorEditor = (() => {
  function normalize(text) {
    const digits = text.trim().replace(/^#/, '');
    if (!/^[a-f0-9]{6}$/i.test(digits)) return null;
    return '#' + digits.toLowerCase();
  }

  function fromHex(hex, lastHue = 0) {
    const [r, g, b] = hex.slice(1).match(/../g).map(part => parseInt(part, 16) / 255);
    const value = Math.max(r, g, b);
    const delta = value - Math.min(r, g, b);
    let hue = lastHue;
    if (delta) {
      let sector;
      if (value === r) sector = (g - b) / delta;
      else if (value === g) sector = (b - r) / delta + 2;
      else sector = (r - g) / delta + 4;
      hue = (sector * 60 + 360) % 360;
    }
    return { hue, saturation: value ? delta / value : 0, value };
  }

  function toHex({ hue, saturation, value }) {
    function channel(n) {
      const k = (n + hue / 60) % 6;
      const level = value * (1 - saturation * Math.max(0, Math.min(k, 4 - k, 1)));
      return Math.round(level * 255).toString(16).padStart(2, '0');
    }
    return '#' + channel(5) + channel(3) + channel(1);
  }

  function mount(name, initial, onChange) {
    const group = document.createElement('div');
    group.className = 'color-editor';
    const label = document.createElement('span');
    label.textContent = name;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'color-chip';
    chip.setAttribute('aria-label', name + '色板');
    chip.setAttribute('aria-expanded', 'false');
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'hex';
    input.spellcheck = false;
    input.autocomplete = 'off';
    input.setAttribute('aria-label', name + ' HEX');
    input.placeholder = '#00aeec';
    const error = document.createElement('small');
    error.className = 'color-error';
    error.setAttribute('role', 'alert');
    error.hidden = true;
    error.textContent = '请输入六位颜色码，例如 #00aeec';
    const panel = document.createElement('div');
    panel.className = 'palette';
    panel.hidden = true;
    const plane = document.createElement('div');
    plane.className = 'sv-plane';
    plane.tabIndex = 0;
    plane.setAttribute('role', 'group');
    plane.setAttribute('aria-label', '左右调整饱和度，上下调整明度');
    const hue = document.createElement('input');
    hue.type = 'range';
    hue.className = 'hue';
    hue.setAttribute('aria-label', name + '色相');
    hue.min = 0;
    hue.max = 360;
    hue.step = 'any';
    panel.append(plane, hue);
    group.append(label, chip, input, error, panel);

    let color = fromHex(initial);
    let hex = initial;
    function paint() {
      chip.style.backgroundColor = hex;
      plane.style.setProperty('--hue', color.hue);
      plane.style.setProperty('--x', color.saturation * 100 + '%');
      plane.style.setProperty('--y', (1 - color.value) * 100 + '%');
      hue.value = color.hue;
    }
    function commit(value) {
      hex = value;
      error.hidden = true;
      input.removeAttribute('aria-invalid');
      paint();
      onChange(hex);
    }
    function pick() {
      input.value = toHex(color);
      commit(input.value);
    }
    function toggle(open) {
      panel.hidden = !open;
      chip.setAttribute('aria-expanded', String(open));
    }
    chip.addEventListener('click', () => toggle(panel.hidden));
    input.addEventListener('input', () => {
      const value = normalize(input.value);
      if (value) {
        color = fromHex(value, color.hue);
        commit(value);
      }
    });
    input.addEventListener('blur', () => {
      if (!normalize(input.value)) {
        error.hidden = false;
        input.setAttribute('aria-invalid', 'true');
      }
      input.value = hex;
    });
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter') input.blur();
      if (event.key === 'Escape') {
        input.value = hex;
        input.blur();
      }
    });
    hue.addEventListener('input', () => {
      color.hue = hue.valueAsNumber;
      pick();
    });
    const clamp = n => Math.max(0, Math.min(1, n));
    function position(event) {
      const rect = plane.getBoundingClientRect();
      color.saturation = clamp((event.clientX - rect.left) / rect.width);
      color.value = 1 - clamp((event.clientY - rect.top) / rect.height);
      pick();
    }
    plane.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      plane.setPointerCapture(event.pointerId);
      position(event);
    });
    plane.addEventListener('pointermove', event => {
      if (plane.hasPointerCapture(event.pointerId)) position(event);
    });
    plane.addEventListener('keydown', event => {
      const step = event.shiftKey ? 0.1 : 0.01;
      switch (event.key) {
        case 'ArrowUp': color.value = clamp(color.value + step); break;
        case 'ArrowDown': color.value = clamp(color.value - step); break;
        case 'ArrowRight': color.saturation = clamp(color.saturation + step); break;
        case 'ArrowLeft': color.saturation = clamp(color.saturation - step); break;
        default: return;
      }
      event.preventDefault();
      pick();
    });
    group.addEventListener('keydown', event => {
      if (event.key === 'Escape') toggle(false);
    });
    input.value = hex;
    paint();
    return group;
  }
  return { mount };
})();

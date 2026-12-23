const CardAppearance = (() => {
  const effects = { tag: '标签', border: '描边', fill: '底色', mask: '遮罩' };

  function paint(card, style, onReveal) {
    const row = card.parentElement;
    const oldButton = card.querySelector(':scope > .dyn-lab-reveal');
    if (!style?.fold) oldButton?.remove();
    delete card.dataset.dynLabLabel;
    for (const key of ['tag', 'border', 'tint', 'mask', 'opacity']) {
      card.style.removeProperty('--dyn-lab-' + key);
    }
    row.style.removeProperty('--dyn-lab-border-width');
    delete card.dataset.dynLabStyle;
    if (!style) return;

    if (style.fold) {
      card.dataset.dynLabStyle = 'fold';
      if (oldButton) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'dyn-lab-reveal';
      button.textContent = '点击查看隐藏动态';
      button.addEventListener('click', event => {
        event.stopPropagation();
        onReveal();
      });
      card.append(button);
      return;
    }
    const active = Object.keys(effects).filter(key => style[key]);
    if (!active.length) return;
    card.dataset.dynLabStyle = active.join(' ');
    if (style.tag) {
      card.dataset.dynLabLabel = style.tagText;
      card.style.setProperty('--dyn-lab-tag', style.tagColor);
    }
    if (style.border) {
      row.style.setProperty('--dyn-lab-border-width', style.borderWidth + 'px');
      card.style.setProperty('--dyn-lab-border', style.borderColor);
    }
    if (style.fill) card.style.setProperty('--dyn-lab-tint', style.fillColor);
    if (style.mask) {
      card.style.setProperty('--dyn-lab-mask', style.maskColor);
      card.style.setProperty('--dyn-lab-opacity', String((100 - style.transparency) / 100));
    }
  }
  return { paint, effects };
})();

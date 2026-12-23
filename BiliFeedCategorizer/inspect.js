function inspectDynamicCard(card) {
  const header = card.querySelector('.bili-dyn-item__header');
  const author = header?.querySelector('.bili-dyn-title__text')?.textContent.trim() || '';

  function parseUrl(value) {
    try {
      return new URL(value, document.baseURI);
    } catch {
      return null;
    }
  }

  const body = card.querySelector('.bili-dyn-content');
  const forwarded = body?.querySelector('.bili-dyn-content__orig.reference');
  const forwardDesc = body?.querySelector('.bili-dyn-content__forw__desc');
  const original = body?.querySelector('.bili-dyn-content__orig');
  let kind = 'unknown';
  if (forwarded || forwardDesc || body?.querySelector('.bili-dyn-content__orig__author')) {
    kind = 'forward';
  } else if (original?.querySelector('.bili-dyn-card-live')) {
    kind = 'live';
  } else if (original?.querySelector('.bili-dyn-card-video')) {
    kind = 'video';
  } else if (original?.querySelector('.bili-dyn-gallery, .bili-dyn-pic, .dyn-card-opus__pics img, .bili-album__preview__picture')) {
    kind = 'image';
  } else if (original?.querySelector('.bili-dyn-content__orig__major > :not(.dyn-card-opus)')) {
    kind = 'other';
  } else if (original?.querySelector('.dyn-card-opus, .bili-dyn-content__orig__desc')?.textContent.trim()) {
    kind = 'text';
  }

  // Bilibili's gift link is marked with .lottery and can contain a trailing
  // zero-width space. A plain mention of the same words is not a lottery.
  const source = forwarded || original || body;
  const hasLottery = source?.querySelector(
    '.opus-text-rich-hl.lottery, a.lottery, .bili-rich-text-lottery, .bili-dyn-card-lottery'
  );
  const lottery = hasLottery ? (kind === 'forward' ? 'forward' : 'original') : null;

  const evidence = new Set();
  if (body?.querySelector('.bili-dyn-card-goods')) evidence.add('商品卡');
  const stores = ['taobao.com', 'tmall.com', 'jd.com', 'yangkeduo.com', 'pinduoduo.com',
    'suning.com', 'vip.com', 'amazon.cn', 'amazon.com', 'mall.bilibili.com'];
  for (const link of body?.querySelectorAll('a[href]') || []) {
    const host = parseUrl(link.getAttribute('href'))?.hostname;
    if (host && stores.some(store => host === store || host.endsWith('.' + store))) evidence.add(host);
  }

  // Read the content container even while a card is folded or filtered out.
  const parts = [body?.textContent || ''];
  for (const node of body?.querySelectorAll('[title], img[alt]') || []) {
    const extra = node.getAttribute('title') || node.getAttribute('alt');
    if (extra) parts.push(extra);
  }
  return { author, kind, lottery, content: parts.join('\n'), evidence: [...evidence] };
}

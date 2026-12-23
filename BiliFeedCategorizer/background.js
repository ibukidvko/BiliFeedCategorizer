chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message?.type !== 'open-classification' || sender.id !== chrome.runtime.id) return;
  chrome.runtime.openOptionsPage().then(() => reply(true), () => reply(false));
  return true;
});

// Session storage is private to the extension. Use the sender's tab ID, never
// a page-supplied ID, so different feeds can keep different selections.
const tabKey = id => 'dynamicFilter:' + id;
chrome.tabs.onRemoved.addListener(id => {
  chrome.storage.session.remove(tabKey(id));
});
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || sender.tab?.id == null) return;
  const key = tabKey(sender.tab.id);
  let task;
  if (message?.type === 'load-filter') {
    task = chrome.storage.session.get(key).then(data => data[key] || null);
  } else if (message?.type === 'save-filter') {
    const { epoch, ids } = message;
    if (!Array.isArray(ids) || !ids.every(id => id === null || typeof id === 'string')) return;
    task = epoch && ids.length
      ? chrome.storage.session.set({ [key]: { epoch, ids } })
      : chrome.storage.session.remove(key);
  } else return;
  task.then(data => reply(data ?? null), () => reply(null));
  return true;
});

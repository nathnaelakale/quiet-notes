chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error) => {
  console.error("Could not enable the Quiet Notes side panel:", error);
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "quiet-notes-open-full-page",
      title: "Open Quiet Notes in full page",
      contexts: ["action"],
    });
  });
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === "quiet-notes-open-full-page") {
    chrome.tabs.create({ url: chrome.runtime.getURL("index.html?view=full") });
  }
});

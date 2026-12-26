const notes = document.querySelector("#notes");
const fullscreenButton = document.querySelector("#fullscreenButton");
const fullscreenLabel = document.querySelector("#fullscreenLabel");
const installButton = document.querySelector("#installButton");
const installDialog = document.querySelector("#installDialog");
const installInstructions = document.querySelector("#installInstructions");
const extensionViewButton = document.querySelector("#extensionViewButton");
const styleToolbar = document.querySelector(".style-toolbar");
const REFRESH_DRAFT_KEY = "quiet-notes-refresh-draft";
const EXTENSION_DRAFT_KEY = "quiet-notes-extension-session-draft";
const isExtensionPage = typeof chrome !== "undefined" && Boolean(chrome.runtime?.id);
const isExtensionFullPage = new URLSearchParams(location.search).get("view") === "full";
let savedSelection = null;

if (isExtensionPage) {
  extensionViewButton.hidden = false;
  document.body.classList.toggle("extension-page", isExtensionFullPage);
  extensionViewButton.textContent = isExtensionFullPage ? "Open side panel ↗" : "Full page ↗";
  extensionViewButton.setAttribute("aria-label", isExtensionFullPage ? "Open Quiet Notes in the side panel" : "Open Quiet Notes in a full browser tab");

  extensionViewButton.addEventListener("click", async () => {
    try {
      if (isExtensionFullPage) {
        const currentTab = await chrome.tabs.getCurrent();
        if (currentTab?.id !== undefined) await chrome.sidePanel.open({ tabId: currentTab.id });
      } else {
        await chrome.tabs.create({ url: chrome.runtime.getURL("index.html?view=full") });
      }
    } catch (error) {
      console.error("Could not switch Quiet Notes views:", error);
    }
  });
}

function animateCanvasBorder() {
  notes.classList.remove("is-rippling");
  void notes.offsetWidth;
  notes.classList.add("is-rippling");
}

notes.addEventListener("pointerdown", animateCanvasBorder);
notes.addEventListener("focus", animateCanvasBorder);
notes.addEventListener("animationend", (event) => {
  if (event.animationName === "canvas-border-ripple") {
    notes.classList.remove("is-rippling");
  }
});

// Keep the draft in this tab's session so a browser-managed update/reload does not erase it.
let noteInMemory = "";
let userHasEdited = false;
try {
  const refreshDraft = sessionStorage.getItem(REFRESH_DRAFT_KEY);
  if (refreshDraft !== null) {
    notes.innerHTML = refreshDraft;
    noteInMemory = refreshDraft;
    sessionStorage.removeItem(REFRESH_DRAFT_KEY);
  }
} catch {
  // Session storage may be unavailable in restricted browser contexts.
}

if (isExtensionPage && chrome.storage?.session) {
  chrome.storage.session.get(EXTENSION_DRAFT_KEY).then((drafts) => {
    if (!userHasEdited && typeof drafts[EXTENSION_DRAFT_KEY] === "string") {
      notes.innerHTML = drafts[EXTENSION_DRAFT_KEY];
      noteInMemory = notes.innerHTML;
    }
  }).catch((error) => console.warn("Could not restore the extension session draft:", error));

  chrome.storage.onChanged.addListener((changes, areaName) => {
    const updatedDraft = changes[EXTENSION_DRAFT_KEY]?.newValue;
    if (areaName === "session" && typeof updatedDraft === "string" && document.activeElement !== notes) {
      notes.innerHTML = updatedDraft;
      noteInMemory = updatedDraft;
    }
  });
}

notes.addEventListener("input", () => {
  userHasEdited = true;
  normalizeFontTags();
  noteInMemory = notes.innerHTML;
  if (isExtensionPage && chrome.storage?.session) {
    chrome.storage.session.set({ [EXTENSION_DRAFT_KEY]: noteInMemory }).catch((error) => {
      console.warn("Could not sync the extension session draft:", error);
    });
  }
});

window.addEventListener("pagehide", () => {
  try {
    if (notes.innerHTML) {
      sessionStorage.setItem(REFRESH_DRAFT_KEY, notes.innerHTML);
    } else {
      sessionStorage.removeItem(REFRESH_DRAFT_KEY);
    }
  } catch {
    // The draft remains in the current page's memory if session storage is unavailable.
  }
});

document.addEventListener("selectionchange", () => {
  const selection = window.getSelection();
  if (
    selection &&
    selection.rangeCount &&
    notes.contains(selection.anchorNode) &&
    (!selection.isCollapsed || document.activeElement === notes)
  ) {
    savedSelection = selection.getRangeAt(0).cloneRange();
  }
});

styleToolbar.addEventListener("pointerdown", () => {
  const selection = window.getSelection();
  if (selection && selection.rangeCount && notes.contains(selection.anchorNode)) {
    savedSelection = selection.getRangeAt(0).cloneRange();
  }
});

function restoreEditorSelection() {
  notes.focus();
  if (!savedSelection || !notes.contains(savedSelection.commonAncestorContainer)) return;
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(savedSelection);
}

function normalizeFontTags() {
  notes.querySelectorAll("font").forEach((font) => {
    const span = document.createElement("span");
    const size = font.getAttribute("size");
    const face = font.getAttribute("face");
    if (size) span.style.fontSize = ["", "12px", "14px", "16px", "18px", "24px", "30px", "36px"][Number(size)] || "";
    if (face) span.style.fontFamily = face;
    while (font.firstChild) span.append(font.firstChild);
    font.replaceWith(span);
  });
}

function runCommand(command, value = null) {
  restoreEditorSelection();
  document.execCommand(command, false, value);
  normalizeFontTags();
  noteInMemory = notes.innerHTML;
  notes.dispatchEvent(new Event("input", { bubbles: true }));
  notes.focus();
}

styleToolbar.querySelectorAll("button[data-command]").forEach((button) => {
  button.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", () => {
    if (button.dataset.command === "indent" || button.dataset.command === "outdent") {
      changeListIndent(button.dataset.command);
    } else {
      runCommand(button.dataset.command);
    }
  });
});

styleToolbar.querySelectorAll("select").forEach((select) => {
  if (select.id === "listStyle" || select.id === "tableSize") return;
  select.addEventListener("change", () => {
    const command = select.id === "fontFamily" ? "fontName" : select.id === "fontSize" ? "fontSize" : "formatBlock";
    runCommand(command, select.value);
  });
});

function closestEditorElement(node, selector) {
  const element = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
  const match = element?.closest(selector);
  return match && notes.contains(match) ? match : null;
}

function changeListIndent(direction) {
  restoreEditorSelection();
  const selection = window.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : savedSelection;
  const list = closestEditorElement(selection?.anchorNode, "ul, ol");
  if (!list || !range) {
    runCommand(direction);
    return;
  }

  const selectedItems = Array.from(list.children).filter((child) =>
    child.tagName === "LI" && range.intersectsNode(child)
  );
  if (!selectedItems.length) return;

  if (direction === "indent") {
    const previousItem = selectedItems[0].previousElementSibling;
    if (!previousItem) {
      const currentMargin = Number.parseFloat(list.style.marginInlineStart) || 0;
      list.style.marginInlineStart = `${currentMargin + 24}px`;
    } else {
      let nestedList = Array.from(previousItem.children).find((child) =>
        child.tagName === list.tagName
      );
      if (!nestedList) {
        nestedList = document.createElement(list.tagName.toLowerCase());
        nestedList.style.listStyleType = list.style.listStyleType;
        previousItem.append(nestedList);
      }
      selectedItems.forEach((item) => nestedList.append(item));
    }
  } else {
    const parentList = list.parentElement;
    const parentItem = parentList?.tagName === "LI" ? parentList : null;
    if (parentItem) {
      const outerList = parentItem.parentElement;
      const insertBefore = parentItem.nextSibling;
      selectedItems.forEach((item) => outerList.insertBefore(item, insertBefore));
      if (!list.children.length) list.remove();
    } else {
      const currentMargin = Number.parseFloat(list.style.marginInlineStart) || 0;
      list.style.marginInlineStart = `${Math.max(0, currentMargin - 24)}px`;
    }
  }
  const nextRange = document.createRange();
  nextRange.selectNodeContents(selectedItems[0]);
  selection.removeAllRanges();
  selection.addRange(nextRange);
  savedSelection = nextRange.cloneRange();
  commitEditorChange();
  notes.focus();
}

function currentTableCell() {
  const selection = window.getSelection();
  const node = selection?.rangeCount ? selection.getRangeAt(0).startContainer : savedSelection?.startContainer;
  return closestEditorElement(node, "td, th");
}

function moveCaretTo(node) {
  if (!node) return;
  const range = document.createRange();
  range.selectNodeContents(node);
  range.collapse(true);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  savedSelection = range.cloneRange();
  notes.focus();
}

function commitEditorChange() {
  noteInMemory = notes.innerHTML;
  notes.dispatchEvent(new Event("input", { bubbles: true }));
}

function applyListStyle(value) {
  if (!value) return;
  const [tagName, listStyle] = value.split(":");
  restoreEditorSelection();
  let list = closestEditorElement(window.getSelection()?.anchorNode, "ul, ol");

  if (list && list.tagName.toLowerCase() !== tagName) {
    const replacement = document.createElement(tagName);
    while (list.firstChild) replacement.append(list.firstChild);
    list.replaceWith(replacement);
    list = replacement;
  } else if (!list) {
    document.execCommand(tagName === "ol" ? "insertOrderedList" : "insertUnorderedList", false, null);
    list = closestEditorElement(window.getSelection()?.anchorNode, "ul, ol");
  }

  if (list) {
    list.style.listStyleType = listStyle;
    commitEditorChange();
  }
  notes.focus();
}

document.querySelector("#listStyle").addEventListener("change", (event) => {
  applyListStyle(event.target.value);
  event.target.value = "";
});

function insertTable(rows, columns) {
  restoreEditorSelection();
  const selection = window.getSelection();
  let activeTable = closestEditorElement(selection?.anchorNode, "table");
  while (activeTable?.parentElement?.closest("table")) {
    activeTable = activeTable.parentElement.closest("table");
  }
  if (activeTable && selection?.rangeCount) {
    const insertionPoint = document.createRange();
    insertionPoint.setStartAfter(activeTable);
    insertionPoint.collapse(true);
    selection.removeAllRanges();
    selection.addRange(insertionPoint);
    savedSelection = insertionPoint.cloneRange();
  }

  const table = document.createElement("table");
  const body = document.createElement("tbody");
  for (let rowIndex = 0; rowIndex < rows; rowIndex += 1) {
    const row = document.createElement("tr");
    for (let columnIndex = 0; columnIndex < columns; columnIndex += 1) {
      const cell = document.createElement("td");
      cell.append(document.createElement("br"));
      row.append(cell);
    }
    body.append(row);
  }
  table.append(body);
  document.execCommand("insertHTML", false, `${table.outerHTML}<p><br></p>`);
  const tables = notes.querySelectorAll("table");
  const insertedTable = tables[tables.length - 1];
  moveCaretTo(insertedTable?.querySelector("td, th"));
  commitEditorChange();
}

document.querySelector("#tableSize").addEventListener("change", (event) => {
  if (event.target.value) {
    const [columns, rows] = event.target.value.split("x").map(Number);
    insertTable(rows, columns);
  }
  event.target.value = "";
});

function updateTable(action) {
  const cell = currentTableCell();
  const table = cell?.closest("table");
  if (!cell || !table) return;

  const row = cell.closest("tr");
  const cellIndex = cell.cellIndex;
  if (action === "add-row") {
    const newRow = document.createElement("tr");
    for (let index = 0; index < row.cells.length; index += 1) {
      const newCell = document.createElement(row.cells[index].tagName.toLowerCase());
      newCell.append(document.createElement("br"));
      newRow.append(newCell);
    }
    row.parentElement.insertBefore(newRow, row.nextElementSibling);
    moveCaretTo(newRow.cells[0]);
  } else if (action === "add-column") {
    let targetCell = null;
    Array.from(table.rows).forEach((tableRow) => {
      const newCell = document.createElement(tableRow.cells[cellIndex]?.tagName.toLowerCase() || "td");
      newCell.append(document.createElement("br"));
      tableRow.insertBefore(newCell, tableRow.cells[cellIndex + 1] || null);
      if (tableRow === row) targetCell = newCell;
    });
    moveCaretTo(targetCell);
  } else if (action === "remove-row") {
    if (table.rows.length > 1) {
      const nextRow = row.nextElementSibling || row.previousElementSibling;
      row.remove();
      moveCaretTo(nextRow?.cells[Math.min(cellIndex, (nextRow?.cells.length || 1) - 1)]);
    }
  } else if (action === "remove-column" && row.cells.length > 1) {
    let targetCell = null;
    Array.from(table.rows).forEach((tableRow) => {
      const removed = tableRow.cells[cellIndex];
      if (removed) {
        if (tableRow === row) targetCell = tableRow.cells[cellIndex + 1] || tableRow.cells[cellIndex - 1];
        removed.remove();
      }
    });
    moveCaretTo(targetCell);
  }
  commitEditorChange();
}

styleToolbar.querySelectorAll("button[data-table-action]").forEach((button) => {
  button.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", () => updateTable(button.dataset.tableAction));
});

notes.addEventListener("keydown", (event) => {
  if (event.key !== "Tab") return;
  const cell = currentTableCell();
  if (cell) {
    const cells = Array.from(cell.closest("table").querySelectorAll("td, th"));
    const nextCell = cells[cells.indexOf(cell) + (event.shiftKey ? -1 : 1)];
    if (nextCell) {
      event.preventDefault();
      moveCaretTo(nextCell);
    } else if (!event.shiftKey) {
      event.preventDefault();
      updateTable("add-row");
    }
    return;
  }
  event.preventDefault();
  changeListIndent(event.shiftKey ? "outdent" : "indent");
});

document.querySelector("#textColor").addEventListener("input", (event) => {
  runCommand("foreColor", event.target.value);
});

document.querySelector("#highlightColor").addEventListener("input", (event) => {
  runCommand("hiliteColor", event.target.value);
});

document.querySelector("#clearStyle").addEventListener("mousedown", (event) => event.preventDefault());
document.querySelector("#clearStyle").addEventListener("pointerdown", (event) => {
  event.preventDefault();
  const selection = window.getSelection();
  if (selection?.rangeCount && notes.contains(selection.anchorNode)) {
    savedSelection = selection.getRangeAt(0).cloneRange();
  }
  clearFormatting();
});
document.querySelector("#clearStyle").addEventListener("click", (event) => {
  if (event.detail === 0) clearFormatting();
});

function clearFormatting() {
  const selection = window.getSelection();
  const range = savedSelection && notes.contains(savedSelection.commonAncestorContainer)
    ? savedSelection.cloneRange()
    : selection?.rangeCount && notes.contains(selection.anchorNode)
      ? selection.getRangeAt(0).cloneRange()
      : null;
  if (!range) return;

  selection.removeAllRanges();
  selection.addRange(range);
  if (range.collapsed) {
    const block = closestEditorElement(range.startContainer, "p, h1, h2, h3, h4, h5, h6, blockquote, li, td, th") || notes;
    range.selectNodeContents(block);
  }

  selection.removeAllRanges();
  selection.addRange(range);
  document.execCommand("removeFormat", false, null);

  const formattedRange = selection.rangeCount ? selection.getRangeAt(0).cloneRange() : range;
  const formattingTags = new Set(["B", "STRONG", "I", "EM", "U", "S", "STRIKE", "FONT"]);
  Array.from(notes.querySelectorAll("b, strong, i, em, u, s, strike, font, span")).forEach((element) => {
    if (!notes.contains(element) || !formattedRange.intersectsNode(element)) return;
    if (formattingTags.has(element.tagName)) {
      element.replaceWith(...element.childNodes);
    } else {
      element.removeAttribute("style");
      if (element.attributes.length === 0) element.replaceWith(...element.childNodes);
    }
  });

  savedSelection = selection.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
  commitEditorChange();
  notes.focus();
}

async function toggleFullscreen() {
  const page = document.querySelector(".page");
  const enteringFocus = !page.classList.contains("focus-mode");
  page.classList.toggle("focus-mode", enteringFocus);
  updateFullscreenButton(enteringFocus);

  try {
    if (enteringFocus && !document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else if (!enteringFocus && document.fullscreenElement) {
      await document.exitFullscreen();
    }
  } catch {
    // Keep the CSS focus view when native full-screen is restricted.
  }
}

function updateFullscreenButton(isFocused = Boolean(document.fullscreenElement)) {
  fullscreenLabel.textContent = isFocused ? "Exit focus" : "Focus";
  fullscreenButton.setAttribute("aria-label", isFocused ? "Exit full screen" : "Enter full screen");
}

fullscreenButton.addEventListener("click", toggleFullscreen);
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement) {
    document.querySelector(".page").classList.remove("focus-mode");
  }
  updateFullscreenButton();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.querySelector(".page").classList.contains("focus-mode")) {
    document.querySelector(".page").classList.remove("focus-mode");
    updateFullscreenButton(false);
  }
});

function enableProgressiveWebAppUpdates() {
  if (!("serviceWorker" in navigator) || location.protocol === "chrome-extension:") return;

  let isReloadingForUpdate = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (isReloadingForUpdate) return;
    isReloadingForUpdate = true;
    location.reload();
  });

  window.addEventListener("load", async () => {
    try {
      const registration = await navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" });
      await registration.update();
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") registration.update().catch(() => {});
      });
    } catch (error) {
      console.warn("Quiet Notes could not check for app updates:", error);
    }
  }, { once: true });
}

enableProgressiveWebAppUpdates();

let deferredInstallPrompt = null;
const isIOSDevice = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isAndroidDevice = /Android/i.test(navigator.userAgent);
const isInstalledPWA = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

if (!isExtensionPage && !isInstalledPWA && (isIOSDevice || isAndroidDevice)) {
  installButton.hidden = false;
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  if (!isExtensionPage && !isInstalledPWA) installButton.hidden = false;
});

installButton.addEventListener("click", async () => {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    if (choice.outcome === "accepted") installButton.hidden = true;
    return;
  }

  if (isIOSDevice) {
    installInstructions.textContent = "On iPhone or iPad, open this page in Safari, tap the Share button, choose ‘Add to Home Screen’, then tap Add. Installing from Chrome on iOS is not supported.";
  } else {
    installInstructions.textContent = "In Chrome, open the ⋮ menu and choose ‘Install app’ or ‘Add to Home screen’. If that option is not shown yet, use the page for a little while and check again.";
  }

  if (typeof installDialog.showModal === "function") installDialog.showModal();
  else window.alert(installInstructions.textContent);
});

document.querySelector("#closeInstallDialog").addEventListener("click", () => installDialog.close());
installDialog.addEventListener("click", (event) => {
  if (event.target === installDialog) installDialog.close();
});

window.addEventListener("appinstalled", () => {
  installButton.hidden = true;
  deferredInstallPrompt = null;
});

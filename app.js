const notes = document.querySelector("#notes");
const fullscreenButton = document.querySelector("#fullscreenButton");
const fullscreenLabel = document.querySelector("#fullscreenLabel");
const memoryNoteLabel = document.querySelector(".memory-note");
const shareButton = document.querySelector("#shareButton");
const shareDialog = document.querySelector("#shareDialog");
const shareStatus = document.querySelector("#shareStatus");
const shareLinkFallback = document.querySelector("#shareLinkFallback");
const styleToolbar = document.querySelector(".style-toolbar");
const styleControls = document.querySelector("#styleControls");
const REFRESH_DRAFT_KEY = "quiet-notes-refresh-draft";
const EXTENSION_DRAFT_KEY = "quiet-notes-extension-session-draft";
const SHARED_DRAFT_PREFIX = "quiet-notes-shared-edit:";
const HOSTED_APP_URL = "https://nathnaelakale.github.io/quiet-notes/";
const SHARE_HASH_PREFIX = "#note=";
const isExtensionPage = typeof chrome !== "undefined" && Boolean(chrome.runtime?.id);
const sharedNoteRequested = location.hash.startsWith(SHARE_HASH_PREFIX);
const sharedDraftKey = sharedNoteRequested ? `${SHARED_DRAFT_PREFIX}${location.hash}` : null;
const styleToggle = document.querySelector("#styleToggle");
let savedSelection = null;

if (sharedNoteRequested) {
  notes.setAttribute("aria-label", "Shared note copy");
  memoryNoteLabel.textContent = "Shared copy · editable";
}

styleToggle.addEventListener("click", () => {
  const isOpen = styleToolbar.classList.toggle("is-open");
  styleToolbar.setAttribute("aria-expanded", String(isOpen));
  styleToggle.setAttribute("aria-expanded", String(isOpen));
  styleToggle.setAttribute("aria-label", isOpen ? "Close text styling" : "Open text styling");
  styleToggle.title = isOpen ? "Close text styling" : "Open text styling";
  if (isOpen) styleControls.querySelector("select, button, input")?.focus({ preventScroll: true });
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && styleToolbar.classList.contains("is-open")) {
    styleToolbar.classList.remove("is-open");
    styleToolbar.setAttribute("aria-expanded", "false");
    styleToggle.setAttribute("aria-expanded", "false");
    styleToggle.setAttribute("aria-label", "Open text styling");
    styleToggle.title = "Open text styling";
    styleToggle.focus({ preventScroll: true });
  }
});

function updateShareButton() {
  shareButton.hidden = !notes.innerText.trim();
}

updateShareButton();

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
  const refreshDraft = sharedNoteRequested ? null : sessionStorage.getItem(REFRESH_DRAFT_KEY);
  if (refreshDraft !== null) {
    notes.innerHTML = refreshDraft;
    noteInMemory = refreshDraft;
    sessionStorage.removeItem(REFRESH_DRAFT_KEY);
  }
} catch {
  // Session storage may be unavailable in restricted browser contexts.
}

if (isExtensionPage && !sharedNoteRequested && chrome.storage?.session) {
  chrome.storage.session.get(EXTENSION_DRAFT_KEY).then((drafts) => {
    if (!userHasEdited && typeof drafts[EXTENSION_DRAFT_KEY] === "string") {
      notes.innerHTML = drafts[EXTENSION_DRAFT_KEY];
      noteInMemory = notes.innerHTML;
      updateShareButton();
    }
  }).catch((error) => console.warn("Could not restore the extension session draft:", error));

  chrome.storage.onChanged.addListener((changes, areaName) => {
    const updatedDraft = changes[EXTENSION_DRAFT_KEY]?.newValue;
    if (areaName === "session" && typeof updatedDraft === "string" && document.activeElement !== notes) {
      notes.innerHTML = updatedDraft;
      noteInMemory = updatedDraft;
      updateShareButton();
    }
  });
}

notes.addEventListener("input", () => {
  userHasEdited = true;
  normalizeFontTags();
  noteInMemory = notes.innerHTML;
  updateShareButton();
  if (sharedDraftKey) {
    try {
      sessionStorage.setItem(sharedDraftKey, noteInMemory);
    } catch {
      // The recipient can keep editing this tab even if session storage is unavailable.
    }
  }
  if (isExtensionPage && !sharedNoteRequested && chrome.storage?.session) {
    chrome.storage.session.set({ [EXTENSION_DRAFT_KEY]: noteInMemory }).catch((error) => {
      console.warn("Could not sync the extension session draft:", error);
    });
  }
});

window.addEventListener("pagehide", () => {
  try {
    if (sharedDraftKey) {
      sessionStorage.setItem(sharedDraftKey, notes.innerHTML);
      return;
    }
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

function sanitizeNoteHTML(sourceHTML) {
  const template = document.createElement("template");
  template.innerHTML = sourceHTML;
  const fragment = template.content;
  const allowedTags = new Set([
    "P", "BR", "DIV", "SPAN", "B", "STRONG", "I", "EM", "U", "S", "STRIKE", "FONT",
    "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "UL", "OL", "LI",
    "TABLE", "TBODY", "THEAD", "TFOOT", "TR", "TD", "TH",
  ]);
  const blockedTags = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "FORM", "INPUT"]);
  const allowedStyles = new Set([
    "color", "background-color", "font-size", "font-family", "font-weight", "font-style",
    "text-decoration", "text-align", "margin-inline-start", "list-style-type",
  ]);
  const allowedAttributes = new Set(["colspan", "rowspan", "scope", "start", "reversed", "type"]);

  function cleanNode(node) {
    if (node.nodeType === Node.TEXT_NODE) return;
    if (node.nodeType !== Node.ELEMENT_NODE) {
      node.remove();
      return;
    }

    if (blockedTags.has(node.tagName)) {
      node.remove();
      return;
    }

    Array.from(node.childNodes).forEach(cleanNode);
    if (!allowedTags.has(node.tagName)) {
      node.replaceWith(...node.childNodes);
      return;
    }

    const safeDeclarations = [];
    for (const property of allowedStyles) {
      const value = node.style.getPropertyValue(property).trim();
      if (value && !/url\s*\(|expression|javascript:/i.test(value)) {
        safeDeclarations.push(`${property}: ${value}`);
      }
    }
    Array.from(node.attributes).forEach((attribute) => {
      if (attribute.name === "style") return;
      if (!allowedAttributes.has(attribute.name)) node.removeAttribute(attribute.name);
    });
    if (safeDeclarations.length) node.setAttribute("style", safeDeclarations.join("; "));
    else node.removeAttribute("style");
  }

  Array.from(fragment.childNodes).forEach(cleanNode);
  return template.innerHTML;
}

function getShareContent() {
  const html = sanitizeNoteHTML(notes.innerHTML);
  const plainText = notes.innerText.trim();
  const documentHTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Quiet Notes</title><style>body{max-width:760px;margin:40px auto;padding:0 24px;color:#30312d;font:16px/1.75 Arial,sans-serif}table{width:100%;border-collapse:collapse}td,th{padding:8px 10px;border:1px solid #e6e7e1;text-align:left;vertical-align:top}th{background:#f2f3ef;font-weight:600}blockquote{margin-left:0;padding-left:16px;border-left:3px solid #d7e3d2;color:#62665d}</style></head><body>${html}</body></html>`;
  return { html, plainText, documentHTML };
}

function setShareStatus(message) {
  shareStatus.textContent = message;
}

function showShareLinkFallback(url) {
  shareLinkFallback.value = url;
  shareLinkFallback.hidden = false;
  shareLinkFallback.focus();
  shareLinkFallback.select();
}

const MAX_SHARE_HTML_BYTES = 500_000;
const MAX_SHARE_URL_LENGTH = 8_000;

function bytesToBase64Url(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function transformShareBytes(bytes, Transformer, outputLimit) {
  const transformer = new Transformer("deflate");
  const stream = new Blob([bytes]).stream().pipeThrough(transformer);
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > outputLimit) {
      await reader.cancel();
      throw new Error("Shared note is too large.");
    }
    chunks.push(value);
  }

  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

async function createHostedShareLink() {
  const { html } = getShareContent();
  if (!html.trim()) throw new Error("Write something in the note before sharing.");

  const encoder = new TextEncoder();
  const rawBytes = encoder.encode(html);
  if (rawBytes.length > MAX_SHARE_HTML_BYTES) throw new Error("This note is too large for a share link. Share the formatted file instead.");

  let mode = "r";
  let payload = rawBytes;
  if (typeof CompressionStream === "function" && typeof DecompressionStream === "function") {
    try {
      const compressed = await transformShareBytes(rawBytes, CompressionStream, MAX_SHARE_HTML_BYTES);
      if (compressed.length < rawBytes.length) {
        mode = "d";
        payload = compressed;
      }
    } catch (error) {
      console.warn("Could not compress note for sharing; using an uncompressed link:", error);
    }
  }

  const url = new URL(HOSTED_APP_URL);
  url.hash = `note=${mode}.${bytesToBase64Url(payload)}`;
  if (url.href.length > MAX_SHARE_URL_LENGTH) {
    throw new Error("This note makes a very long link. Share the formatted HTML file instead.");
  }
  return url.href;
}

async function loadHostedSharedNote() {
  if (!sharedNoteRequested) return;
  try {
    let sharedHTML = null;
    try {
      sharedHTML = sessionStorage.getItem(sharedDraftKey);
    } catch {
      // Fall back to the original note encoded in the share URL.
    }

    if (sharedHTML === null) {
      const payload = decodeURIComponent(location.hash.slice(SHARE_HASH_PREFIX.length));
      const separator = payload.indexOf(".");
      if (separator < 1) throw new Error("Invalid share link.");
      const mode = payload.slice(0, separator);
      let bytes = base64UrlToBytes(payload.slice(separator + 1));
      if (bytes.length > MAX_SHARE_HTML_BYTES) throw new Error("Shared note is too large.");

      if (mode === "d") {
        if (typeof DecompressionStream !== "function") throw new Error("This browser cannot open compressed note links. Try an up-to-date browser.");
        bytes = await transformShareBytes(bytes, DecompressionStream, MAX_SHARE_HTML_BYTES);
      } else if (mode !== "r") {
        throw new Error("Unsupported share link.");
      }

      sharedHTML = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    }

    notes.innerHTML = sanitizeNoteHTML(sharedHTML);
    noteInMemory = notes.innerHTML;
    updateShareButton();
  } catch (error) {
    console.warn("Could not open shared note:", error);
    notes.textContent = "This shared note link is invalid or too large to open.";
    updateShareButton();
  }
}

shareButton.addEventListener("click", () => {
  setShareStatus("");
  shareLinkFallback.hidden = true;
  if (typeof shareDialog.showModal === "function") shareDialog.showModal();
  else setShareStatus("Sharing options are not available in this browser.");
});

document.querySelector("#shareHostedLink").addEventListener("click", async () => {
  let url;
  try {
    url = await createHostedShareLink();
    if (navigator.share) {
      try {
        await navigator.share({
          title: "A note from Quiet Notes",
          text: "Open this formatted note in Quiet Notes:",
          url,
        });
        setShareStatus("Share sheet opened.");
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
        console.warn("Could not open the native share sheet:", error);
      }
    }

    await navigator.clipboard.writeText(url);
    setShareStatus("Hosted share link copied.");
  } catch (error) {
    console.warn("Could not share hosted note link:", error);
    setShareStatus(error.message || "Could not create or share this note link.");
    if (url) showShareLinkFallback(url);
  }
});

document.querySelector("#copyHostedLink").addEventListener("click", async () => {
  let url;
  try {
    url = await createHostedShareLink();
    await navigator.clipboard.writeText(url);
    shareLinkFallback.hidden = true;
    setShareStatus("Hosted share link copied. Anyone with the link can view this note.");
  } catch (error) {
    console.warn("Could not copy hosted note link:", error);
    setShareStatus(error.message || "Clipboard access is unavailable. Select and copy the link below.");
    if (url) showShareLinkFallback(url);
  }
});

document.querySelector("#copyFormatted").addEventListener("click", async () => {
  const { html, plainText } = getShareContent();
  try {
    if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
      setShareStatus("Formatted clipboard is not supported here. Export the HTML file to keep formatting.");
      return;
    }
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([plainText], { type: "text/plain" }),
      }),
    ]);
    setShareStatus("Formatted note copied. Paste into an app that accepts rich text.");
  } catch (error) {
    console.warn("Could not copy formatted note:", error);
    setShareStatus("Could not copy formatted text here. Export the HTML file to keep formatting.");
  }
});

document.querySelector("#copyPlain").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(getShareContent().plainText);
    setShareStatus("Plain text copied.");
  } catch (error) {
    console.warn("Could not copy note text:", error);
    setShareStatus("Clipboard access is unavailable in this browser.");
  }
});

document.querySelector("#shareHtmlFile").addEventListener("click", async () => {
  const file = new File([getShareContent().documentHTML], "quiet-notes.html", { type: "text/html" });
  try {
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ title: "Quiet Notes", files: [file] });
      setShareStatus("Formatted note shared.");
      return;
    }
  } catch (error) {
    if (error.name === "AbortError") return;
    console.warn("Could not open the native share sheet:", error);
  }

  const url = URL.createObjectURL(file);
  const downloadLink = document.createElement("a");
  downloadLink.href = url;
  downloadLink.download = file.name;
  document.body.append(downloadLink);
  downloadLink.click();
  downloadLink.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  setShareStatus("Formatted HTML file downloaded.");
});

document.querySelector("#closeShareDialog").addEventListener("click", () => shareDialog.close());
shareDialog.addEventListener("click", (event) => {
  if (event.target === shareDialog) shareDialog.close();
});

loadHostedSharedNote();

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

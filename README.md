# Quiet Notes

Quiet Notes is a minimalist writing space for capturing thoughts without distractions. Its rich-text canvas supports headings, text styling, color, nested lists, and simple tables, with a one-click focus view. Use it in Chrome's side panel or a full browser tab on desktop, or install it as a PWA on desktop and mobile.

The same static app powers a Chrome extension and an installable PWA. The extension's side-panel and full-tab views share a temporary browser-session draft. The PWA keeps a draft in the current tab session and restores it across browser-managed reloads. Notes are not uploaded or permanently stored by the app.

When a note has content, use the share icon in the header to share a hosted URL that carries the formatted note in its URL fragment, copy rich text, copy plain text, or share/download a formatted HTML file. Recipients can continue editing their own copy and create a new link. The note is not uploaded to a server, but anyone with the full link can read it; the link is not encrypted and may be long. Rich-text paste preserves formatting only in destinations that accept formatted clipboard content; some social platforms intentionally convert pasted content to plain text. The HTML file retains the note's formatting when opened in a browser.

The text-formatting controls start collapsed into a floating button at the bottom-right. Tap/click it to expand the toolbar from that corner; the close icon at the same end retracts it. Shared-link recipients can edit the note copy, and their edits are retained for that browser tab's session; sharing again creates a new link.

## Run locally

The existing local server can serve this folder at `http://127.0.0.1:8000/`. Service workers work on localhost. The extension can also be loaded directly from this folder.

## Chrome extension

1. Open `chrome://extensions` in desktop Chrome and enable **Developer mode**.
2. Choose **Load unpacked** and select this folder.
3. Click the extension button to open Quiet Notes in Chrome's side panel. To open a full browser tab instead, right-click the extension icon in Chrome's toolbar and choose **Open Quiet Notes in full page**. Click the extension icon again whenever you want the side panel. Both views share the current-session draft.

For user distribution, create a Chrome Web Store developer account and upload `dist/quiet-notes-extension-v1.0.0.zip` as the first version, then complete the listing and privacy details. Chrome delivers each approved store release to installed users automatically. The GitHub workflow also builds a versioned ZIP on every push to `main`.

To submit subsequent versions automatically, first publish the extension once in the Web Store, then configure the repository variable `CWS_PUBLISH_ENABLED=true` and these GitHub Actions secrets: `CWS_PUBLISHER_ID`, `CWS_ITEM_ID`, `CWS_CLIENT_ID`, `CWS_CLIENT_SECRET`, and `CWS_REFRESH_TOKEN`. The publishing workflow uploads and submits each `main` update to the Web Store for its standard review. Google requires 2-step verification for the developer account.

## PWA and continuous deployment

1. In `nathnaelakale/quiet-notes`, open **Settings → Pages** and choose **GitHub Actions** as the deployment source.
2. Check the **Actions** tab for a successful **Deploy Quiet Notes PWA** run; GitHub Pages then shows the HTTPS site URL.
3. Open that URL on desktop or mobile. Chrome handles installation from its own browser prompt or menu (**Install app** / **Add to Home screen**) when available; there is no install control inside the app. On iPhone or iPad, open the URL in Safari and use **Share → Add to Home Screen**; iOS requires this manual Safari step.
4. Future pushes to `main` deploy the PWA automatically.

Each deployment embeds the commit ID into the service worker. The app checks for updates at launch and when it returns to the foreground, activates the new worker, preserves the current draft for that tab session, and reloads into the update. The service worker fetches online content first and uses its cache only as an offline fallback.

## Privacy policy

The public privacy policy is available at [https://nathnaelakale.github.io/quiet-notes/privacy.html](https://nathnaelakale.github.io/quiet-notes/privacy.html) after GitHub Pages is enabled and its deployment workflow succeeds. Use that URL in the Chrome Web Store's Privacy policy field.

Chrome extensions are not supported by Chrome on Android or iOS. Use the PWA on phones; install the iPhone PWA from Safari.

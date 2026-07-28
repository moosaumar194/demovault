/**
 * Client-side deterrents injected into the demo iframe.
 *
 * Scope check: this stops casual copying by a non-technical client — right
 * click, "save page as", text selection, drag-out, the F12 reflex. It is NOT a
 * security boundary. Anyone who knows to open the network tab can still read
 * the HTML. See README "Known limitations" before promising otherwise.
 */

const PROTECTION_JS = `
(function () {
  "use strict";

  var stop = function (e) {
    e.preventDefault();
    e.stopPropagation();
    return false;
  };

  // Right click / long press context menu.
  document.addEventListener("contextmenu", stop, true);

  // Text selection and drag-to-desktop.
  document.addEventListener("selectstart", stop, true);
  document.addEventListener("dragstart", stop, true);
  document.addEventListener("copy", stop, true);
  document.addEventListener("cut", stop, true);

  // Devtools / view-source / save keyboard shortcuts.
  document.addEventListener(
    "keydown",
    function (e) {
      var k = (e.key || "").toLowerCase();
      var ctrl = e.ctrlKey || e.metaKey;

      var blocked =
        e.keyCode === 123 ||                       // F12
        k === "f12" ||
        (ctrl && e.shiftKey && (k === "i" || k === "j" || k === "c")) ||
        (ctrl && (k === "u" || k === "s" || k === "p"));

      if (blocked) return stop(e);
    },
    true
  );

  // Anti-debugger tripwire: if devtools is open and paused on this statement,
  // stepping through the demo becomes tedious. Harmless when devtools is shut.
  setInterval(function () {
    debugger;
  }, 1000);
})();
`;

/** Disables selection/highlight inside the iframe without touching layout. */
const PROTECTION_CSS = `
  * {
    -webkit-user-select: none !important;
    -moz-user-select: none !important;
    -ms-user-select: none !important;
    user-select: none !important;
    -webkit-touch-callout: none !important;
  }
  /* Inputs stay usable so interactive demos still work. */
  input, textarea, select, [contenteditable="true"] {
    -webkit-user-select: text !important;
    -moz-user-select: text !important;
    -ms-user-select: text !important;
    user-select: text !important;
  }
`;

const PAYLOAD = `<style>${PROTECTION_CSS}</style>\n<script>${PROTECTION_JS}</script>`;

/**
 * Insert the protection payload into a demo's HTML.
 *
 * Handles full documents, `<body>`-only fragments, and bare markup, so a
 * freelancer can paste whatever they have without it silently no-op-ing.
 */
export function injectProtection(html: string): string {
  // Preferred: end of <head>, so listeners bind before content renders.
  const headClose = html.search(/<\/head\s*>/i);
  if (headClose !== -1) {
    return html.slice(0, headClose) + PAYLOAD + html.slice(headClose);
  }

  // Otherwise: immediately after the opening <body> tag.
  const bodyOpen = html.match(/<body[^>]*>/i);
  if (bodyOpen && bodyOpen.index !== undefined) {
    const at = bodyOpen.index + bodyOpen[0].length;
    return html.slice(0, at) + PAYLOAD + html.slice(at);
  }

  // Fragment with no document structure — prepend.
  return PAYLOAD + html;
}

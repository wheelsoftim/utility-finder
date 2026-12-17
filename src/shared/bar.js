// <wot-bar> — the shared Wheels of Tim header bar (knowledge/web-app-standard.md).
// Plain ES module, Shadow DOM, no frameworks, no dependencies, no animations.
// Reads brand and apps from ../config.js; renders nothing when brand.show is false
// or when the current hostname matches brand.hideOnHosts.
import { config } from "../config.js";

const STYLE = `
:host { display: block; }
.bar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: max(4px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) 4px max(16px, env(safe-area-inset-left));
  background: var(--surface, #FFFDF8);
  color: var(--text, #15202B);
  border-bottom: 1px solid var(--border, #E1DCD0);
}
.brand {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 8px;
  color: inherit;
  font-weight: 700;
  text-decoration: none;
  white-space: nowrap;
}
.links {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 4px;
}
.links a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 6px 12px;
  border-radius: 8px;
  color: inherit;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
}
.links a:hover { text-decoration: underline; }
.links a[aria-current="page"] { box-shadow: inset 0 -3px 0 var(--gold, #9A6B12); }
.menu {
  display: none;
  margin-left: auto;
  min-height: 44px;
  min-width: 44px;
  padding: 6px 12px;
  border: 1px solid var(--border, #E1DCD0);
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
a:focus-visible, button:focus-visible {
  outline: 2px solid var(--gold, #9A6B12);
  outline-offset: 2px;
}
@media (max-width: 600px) {
  .menu { display: inline-flex; align-items: center; gap: 6px; }
  .links {
    display: none;
    position: absolute;
    top: 100%;
    right: 8px;
    flex-direction: column;
    align-items: stretch;
    gap: 0;
    min-width: 180px;
    padding: 8px;
    background: var(--surface, #FFFDF8);
    border: 1px solid var(--border, #E1DCD0);
    border-radius: 12px;
    box-shadow: 0 8px 24px rgba(15, 28, 42, 0.18);
    z-index: 1200;
  }
  .links.open { display: flex; }
  .links a { width: 100%; box-sizing: border-box; }
  .bar { position: relative; }
}
@media (prefers-color-scheme: dark) {
  .bar { background: var(--surface, #17222E); color: var(--text, #EAF0F6); border-bottom-color: var(--border, #263545); }
  .links { background: var(--surface, #17222E); border-color: var(--border, #263545); }
  .menu { border-color: var(--border, #263545); }
}
`;

function escapeHTML(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function normalizePath(path) {
  if (!path) return "/";
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

export function barHiddenOnHost(cfg, hostname) {
  if (cfg?.brand?.show === false) return true;
  const blocked = cfg?.brand?.hideOnHosts;
  if (!Array.isArray(blocked) || !hostname) return false;
  const host = String(hostname).toLowerCase();
  return blocked.some((h) => String(h).toLowerCase() === host);
}

export function renderBarHTML(cfg, currentPath) {
  const brand = cfg?.brand ?? {};
  const apps = Array.isArray(cfg?.apps) ? cfg.apps : [];
  const current = normalizePath(currentPath);
  const links = apps
    .map((app) => {
      const href = app?.href ?? "#";
      const isCurrent = normalizePath(href) === current;
      return `<a href="${escapeHTML(href)}"${isCurrent ? ' aria-current="page"' : ""}>${escapeHTML(app?.name ?? "")}</a>`;
    })
    .join("");
  return `<div class="bar">`
    + `<a class="brand" href="${escapeHTML(brand.link ?? "/")}">${escapeHTML(brand.name ?? "Wheels of Tim")}</a>`
    + `<nav class="links" id="wot-menu" aria-label="App switcher">${links}</nav>`
    + `<button class="menu" type="button" aria-expanded="false" aria-controls="wot-menu">Apps <span aria-hidden="true">▾</span></button>`
    + `</div>`;
}

const BaseElement = typeof HTMLElement === "function" ? HTMLElement : class {};

export class WotBar extends BaseElement {
  connectedCallback() {
    const hostname = typeof window !== "undefined" && window.location ? window.location.hostname : "";
    if (barHiddenOnHost(config, hostname)) {
      this.setAttribute("hidden", "");
      return;
    }
    const shadow = this.attachShadow({ mode: "open" });
    const path = typeof window !== "undefined" && window.location ? window.location.pathname : "/";
    shadow.innerHTML = `<style>${STYLE}</style>` + renderBarHTML(config, path);
    const button = shadow.querySelector(".menu");
    const nav = shadow.querySelector(".links");
    if (!button || !nav) return;
    button.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      button.setAttribute("aria-expanded", String(open));
    });
    this._onKeyDown = (event) => {
      if (event.key === "Escape" && nav.classList.contains("open")) {
        nav.classList.remove("open");
        button.setAttribute("aria-expanded", "false");
        button.focus();
      }
    };
    this.addEventListener("keydown", this._onKeyDown);
    this._onOutsideClick = (event) => {
      if (nav.classList.contains("open") && !this.contains(event.target)) {
        nav.classList.remove("open");
        button.setAttribute("aria-expanded", "false");
      }
    };
    document.addEventListener("click", this._onOutsideClick);
  }

  disconnectedCallback() {
    if (this._onKeyDown) this.removeEventListener("keydown", this._onKeyDown);
    if (this._onOutsideClick) document.removeEventListener("click", this._onOutsideClick);
  }
}

if (typeof customElements !== "undefined" && !customElements.get("wot-bar")) {
  customElements.define("wot-bar", WotBar);
}

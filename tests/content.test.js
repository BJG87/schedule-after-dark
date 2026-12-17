const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const contentApi = require("../src/content.js");

const ROOT_DIR = path.resolve(__dirname, "..");
const SRC_DIR = path.join(ROOT_DIR, "src");
const LEGACY_DIR = path.join(ROOT_DIR, "legacy", "v0.0.2");

function camelToKebab(str) {
  return str.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

function kebabToCamel(str) {
  return str.replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
}

function splitTopLevel(input, delimiter) {
  const parts = [];
  let current = "";
  let bracketDepth = 0;
  let parenDepth = 0;
  let quote = null;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quote) {
      current += ch;
      if (ch === quote && input[i - 1] !== "\\") {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === "[") bracketDepth += 1;
    else if (ch === "]") bracketDepth -= 1;
    else if (ch === "(") parenDepth += 1;
    else if (ch === ")") parenDepth -= 1;

    if (ch === delimiter && bracketDepth === 0 && parenDepth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function tokenizeCombinators(selector) {
  const tokens = [];
  let current = "";
  let bracketDepth = 0;
  let parenDepth = 0;
  let quote = null;

  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i];
    if (quote) {
      current += ch;
      if (ch === quote && selector[i - 1] !== "\\") quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === "[") bracketDepth += 1;
    else if (ch === "]") bracketDepth -= 1;
    else if (ch === "(") parenDepth += 1;
    else if (ch === ")") parenDepth -= 1;

    if (bracketDepth === 0 && parenDepth === 0 && (ch === ">" || /\s/.test(ch))) {
      if (current.trim()) {
        tokens.push({ type: "simple", value: current.trim() });
        current = "";
      }
      if (ch === ">") {
        if (tokens.length && tokens[tokens.length - 1].type === "desc") {
          tokens[tokens.length - 1] = { type: "child" };
        } else {
          tokens.push({ type: "child" });
        }
      } else if (
        tokens.length &&
        tokens[tokens.length - 1].type === "simple"
      ) {
        tokens.push({ type: "desc" });
      }
      continue;
    }
    current += ch;
  }
  if (current.trim()) {
    tokens.push({ type: "simple", value: current.trim() });
  }
  return tokens;
}

function matchesSimpleSelector(el, simple) {
  if (!el || el.nodeType !== 1) return false;
  let i = 0;

  // Optional tag name at start
  let tag = "";
  while (i < simple.length && /[a-zA-Z0-9_-]/.test(simple[i])) {
    tag += simple[i];
    i += 1;
  }
  if (tag && el.tagName.toLowerCase() !== tag.toLowerCase()) {
    return false;
  }

  while (i < simple.length) {
    const ch = simple[i];
    if (ch === ".") {
      i += 1;
      let cls = "";
      while (i < simple.length && /[a-zA-Z0-9_-]/.test(simple[i])) {
        cls += simple[i];
        i += 1;
      }
      if (!el.classList.contains(cls)) return false;
    } else if (ch === "#") {
      i += 1;
      let id = "";
      while (i < simple.length && /[a-zA-Z0-9_-]/.test(simple[i])) {
        id += simple[i];
        i += 1;
      }
      if (el.getAttribute("id") !== id) return false;
    } else if (ch === "[") {
      const end = simple.indexOf("]", i);
      if (end === -1) return false;
      const expr = simple.slice(i + 1, end).trim();
      i = end + 1;
      const prefixIdx = expr.indexOf("^=");
      const eqIdx = expr.indexOf("=");
      if (prefixIdx !== -1) {
        const attr = expr.slice(0, prefixIdx).trim();
        const val = expr.slice(prefixIdx + 2).trim().replace(/^["']|["']$/g, "");
        const actual = el.getAttribute(attr);
        if (typeof actual !== "string" || !actual.startsWith(val)) return false;
      } else if (eqIdx !== -1) {
        const attr = expr.slice(0, eqIdx).trim();
        const val = expr.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
        if (el.getAttribute(attr) !== val) return false;
      } else {
        if (!el.hasAttribute(expr)) return false;
      }
    } else if (simple.slice(i, i + 5) === ":not(") {
      let depth = 1;
      let j = i + 5;
      while (j < simple.length && depth > 0) {
        if (simple[j] === "(") depth += 1;
        else if (simple[j] === ")") depth -= 1;
        j += 1;
      }
      const inner = simple.slice(i + 5, j - 1);
      i = j;
      if (matchesSelector(el, inner)) return false;
    } else {
      i += 1;
    }
  }
  return true;
}

function matchesSingleSelector(el, selector) {
  const tokens = tokenizeCombinators(selector);
  if (tokens.length === 0) return false;

  function matchAt(node, tokenIdx) {
    const token = tokens[tokenIdx];
    if (!token || token.type !== "simple") return false;
    if (!matchesSimpleSelector(node, token.value)) return false;
    if (tokenIdx === 0) return true;

    const comb = tokens[tokenIdx - 1];
    if (comb.type === "child") {
      return node.parentElement ? matchAt(node.parentElement, tokenIdx - 2) : false;
    }
    let anc = node.parentElement;
    while (anc) {
      if (matchAt(anc, tokenIdx - 2)) return true;
      anc = anc.parentElement;
    }
    return false;
  }

  return matchAt(el, tokens.length - 1);
}

function matchesSelector(el, selectorList) {
  const parts = splitTopLevel(selectorList, ",");
  return parts.some((sel) => matchesSingleSelector(el, sel));
}

function createMockDOM(options = {}) {
  const observers = new Set();

  class MockEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.bubbles = Boolean(init.bubbles);
      this.cancelable = Boolean(init.cancelable);
      this.defaultPrevented = false;
      this.propagationStopped = false;
      this.immediatePropagationStopped = false;
      this.target = null;
      this.currentTarget = null;
      Object.assign(this, init);
    }
    preventDefault() {
      if (this.cancelable) this.defaultPrevented = true;
    }
    stopPropagation() {
      this.propagationStopped = true;
    }
    stopImmediatePropagation() {
      this.propagationStopped = true;
      this.immediatePropagationStopped = true;
    }
  }

  class MockMouseEvent extends MockEvent {}
  class MockKeyboardEvent extends MockEvent {}

  function notifyObservers(record) {
    for (const obs of observers) {
      obs._notify(record);
    }
  }

  class MockMutationObserver {
    constructor(cb) {
      this._cb = cb;
      this._target = null;
      this._options = null;
    }
    observe(target, opts) {
      this._target = target;
      this._options = opts;
      observers.add(this);
    }
    disconnect() {
      observers.delete(this);
    }
    _notify(record) {
      if (!this._target) return;
      let cur = record.target;
      let inside = false;
      while (cur) {
        if (cur === this._target) {
          inside = true;
          break;
        }
        cur = cur.parentNode;
      }
      if (!inside) return;
      if (record.type === "childList" && this._options.childList) {
        this._cb([record], this);
      } else if (record.type === "attributes" && this._options.attributes) {
        if (
          !this._options.attributeFilter ||
          this._options.attributeFilter.includes(record.attributeName)
        ) {
          this._cb([record], this);
        }
      }
    }
  }

  class MockElement {
    constructor(tagName, ownerDocument) {
      this.nodeType = 1;
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = ownerDocument;
      this.parentNode = null;
      this.children = [];
      this._attrs = new Map();
      this._styles = new Map();
      this._listeners = new Map();
      this._text = "";
      this.hidden = false;

      this.classList = {
        add: (...names) => {
          const cur = new Set(
            (this.getAttribute("class") || "").split(/\s+/).filter(Boolean)
          );
          for (const n of names) cur.add(n);
          this.setAttribute("class", Array.from(cur).join(" "));
        },
        remove: (...names) => {
          const cur = new Set(
            (this.getAttribute("class") || "").split(/\s+/).filter(Boolean)
          );
          for (const n of names) cur.delete(n);
          this.setAttribute("class", Array.from(cur).join(" "));
        },
        contains: (name) => {
          return (this.getAttribute("class") || "")
            .split(/\s+/)
            .filter(Boolean)
            .includes(name);
        },
      };

      this.dataset = new Proxy(
        {},
        {
          get: (_, prop) => this.getAttribute(`data-${camelToKebab(String(prop))}`) ?? undefined,
          set: (_, prop, val) => {
            this.setAttribute(`data-${camelToKebab(String(prop))}`, String(val));
            return true;
          },
          deleteProperty: (_, prop) => {
            this.removeAttribute(`data-${camelToKebab(String(prop))}`);
            return true;
          },
        }
      );

      this.style = new Proxy(
        {
          setProperty: (prop, value) => {
            this._styles.set(camelToKebab(prop), String(value));
            notifyObservers({
              type: "attributes",
              target: this,
              attributeName: "style",
            });
          },
          removeProperty: (prop) => {
            const key = camelToKebab(prop);
            const prev = this._styles.get(key) || "";
            this._styles.delete(key);
            notifyObservers({
              type: "attributes",
              target: this,
              attributeName: "style",
            });
            return prev;
          },
          getPropertyValue: (prop) => this._styles.get(camelToKebab(prop)) || "",
        },
        {
          get: (target, prop) => {
            if (prop in target) return target[prop];
            return this._styles.get(camelToKebab(String(prop))) || "";
          },
          set: (_, prop, val) => {
            const key = camelToKebab(String(prop));
            if (val === "" || val === null || val === undefined) {
              this._styles.delete(key);
            } else {
              this._styles.set(key, String(val));
            }
            notifyObservers({
              type: "attributes",
              target: this,
              attributeName: "style",
            });
            return true;
          },
        }
      );
    }

    get parentElement() {
      return this.parentNode && this.parentNode.nodeType === 1
        ? this.parentNode
        : null;
    }

    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === this.ownerDocument.documentElement) return true;
        cur = cur.parentNode;
      }
      return false;
    }

    get nextSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.children.indexOf(this);
      return idx >= 0 ? this.parentNode.children[idx + 1] || null : null;
    }

    get nextElementSibling() {
      return this.nextSibling;
    }

    get className() {
      return this.getAttribute("class") || "";
    }

    set className(val) {
      this.setAttribute("class", String(val));
    }

    get textContent() {
      if (this.children.length === 0) return this._text;
      return this._text + this.children.map((c) => c.textContent).join("");
    }

    set textContent(val) {
      this._text = String(val);
    }

    setAttribute(name, value) {
      this._attrs.set(name, String(value));
      notifyObservers({
        type: "attributes",
        target: this,
        attributeName: name,
      });
    }

    getAttribute(name) {
      return this._attrs.has(name) ? this._attrs.get(name) : null;
    }

    hasAttribute(name) {
      return this._attrs.has(name);
    }

    removeAttribute(name) {
      this._attrs.delete(name);
      notifyObservers({
        type: "attributes",
        target: this,
        attributeName: name,
      });
    }

    appendChild(child) {
      if (child.parentNode) {
        child.remove();
      }
      child.parentNode = this;
      this.children.push(child);
      notifyObservers({
        type: "childList",
        target: this,
        addedNodes: [child],
        removedNodes: [],
      });
      return child;
    }

    insertBefore(newNode, refNode) {
      if (!refNode) return this.appendChild(newNode);
      if (newNode.parentNode) newNode.remove();
      const idx = this.children.indexOf(refNode);
      if (idx === -1) return this.appendChild(newNode);
      newNode.parentNode = this;
      this.children.splice(idx, 0, newNode);
      notifyObservers({
        type: "childList",
        target: this,
        addedNodes: [newNode],
        removedNodes: [],
      });
      return newNode;
    }

    insertAdjacentElement(position, element) {
      if (position === "afterend" && this.parentNode) {
        this.parentNode.insertBefore(element, this.nextSibling);
        return element;
      }
      return null;
    }

    remove() {
      if (!this.parentNode) return;
      const parent = this.parentNode;
      const idx = parent.children.indexOf(this);
      if (idx !== -1) {
        parent.children.splice(idx, 1);
      }
      this.parentNode = null;
      notifyObservers({
        type: "childList",
        target: parent,
        addedNodes: [],
        removedNodes: [this],
      });
    }

    matches(selector) {
      return matchesSelector(this, selector);
    }

    closest(selector) {
      let cur = this;
      while (cur && cur.nodeType === 1) {
        if (matchesSelector(cur, selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }

    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }

    querySelectorAll(selector) {
      const results = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (matchesSelector(child, selector)) {
            results.push(child);
          }
          walk(child);
        }
      };
      walk(this);
      return results;
    }

    addEventListener(type, fn, capture = false) {
      if (!this._listeners.has(type)) this._listeners.set(type, []);
      this._listeners.get(type).push({ fn, capture: Boolean(capture) });
    }

    dispatchEvent(event) {
      event.target = this;
      const pathNodes = [];
      let cur = this;
      while (cur) {
        pathNodes.push(cur);
        cur = cur.parentNode;
      }

      // Capture phase (top -> target)
      for (let i = pathNodes.length - 1; i >= 0; i -= 1) {
        const node = pathNodes[i];
        if (!node._listeners) continue;
        const list = (node._listeners.get(event.type) || []).filter(
          (l) => l.capture
        );
        for (const l of list) {
          event.currentTarget = node;
          l.fn.call(node, event);
          if (event.immediatePropagationStopped) return !event.defaultPrevented;
        }
        if (event.propagationStopped) return !event.defaultPrevented;
      }

      // Bubble phase (target -> top)
      for (let i = 0; i < pathNodes.length; i += 1) {
        const node = pathNodes[i];
        if (!node._listeners) continue;
        const list = (node._listeners.get(event.type) || []).filter(
          (l) => !l.capture
        );
        for (const l of list) {
          event.currentTarget = node;
          l.fn.call(node, event);
          if (event.immediatePropagationStopped) return !event.defaultPrevented;
        }
        if (!event.bubbles || event.propagationStopped) {
          return !event.defaultPrevented;
        }
      }
      return !event.defaultPrevented;
    }

    getBoundingClientRect() {
      return { left: 10, top: 20, width: 80, height: 36, right: 90, bottom: 56 };
    }

    blur() {}
  }

  const doc = {
    nodeType: 9,
    documentElement: null,
    body: null,
    defaultView: null,
    _listeners: new Map(),
    createElement(tag) {
      return new MockElement(tag, doc);
    },
    createElementNS(_ns, tag) {
      return new MockElement(tag, doc);
    },
    querySelector(selector) {
      return doc.documentElement.querySelector(selector);
    },
    querySelectorAll(selector) {
      return doc.documentElement.querySelectorAll(selector);
    },
    addEventListener(type, fn, capture = false) {
      if (!doc._listeners.has(type)) doc._listeners.set(type, []);
      doc._listeners.get(type).push({ fn, capture: Boolean(capture) });
    },
  };

  doc.defaultView = {
    MouseEvent: MockMouseEvent,
    KeyboardEvent: MockKeyboardEvent,
    MutationObserver: MockMutationObserver,
    navigator: {
      platform: options.platform || "MacIntel",
      userAgent: options.userAgent || "Mozilla/5.0 (Macintosh)",
    },
    getComputedStyle(el) {
      return {
        display: el._styles.get("display") || "inline-flex",
        visibility: el._styles.get("visibility") || "visible",
        opacity: el._styles.get("opacity") || "1",
        backgroundColor: el._styles.get("background-color") || "rgb(11, 87, 208)",
        color: el._styles.get("color") || "rgb(255, 255, 255)",
        height: el._styles.get("height") || "36px",
        borderRadius: el._styles.get("border-radius") || "18px",
        fontFamily: el._styles.get("font-family") || '"Google Sans", Roboto',
        fontSize: el._styles.get("font-size") || "14px",
        fontWeight: el._styles.get("font-weight") || "500",
      };
    },
  };

  doc.documentElement = new MockElement("html", doc);
  doc.body = new MockElement("body", doc);
  doc.documentElement.appendChild(doc.body);

  return { doc, MockMouseEvent, MockKeyboardEvent };
}

function buildGmailComposeFixture(doc, options = {}) {
  const {
    includeMoreOptions = true,
    includeInlineScheduleItem = true,
    includeSendAndArchive = false,
    useLegacySendClassesOnly = false,
  } = options;

  const composeRoot = doc.createElement("div");
  composeRoot.setAttribute("role", "dialog");
  composeRoot.className = "M9";

  const bodyEditable = doc.createElement("div");
  bodyEditable.setAttribute("contenteditable", "true");
  composeRoot.appendChild(bodyEditable);

  const iz = doc.createElement("div");
  iz.className = "IZ";
  const up = doc.createElement("div");
  up.className = "Up";
  iz.appendChild(up);
  composeRoot.appendChild(iz);

  let sendAndArchiveBtn = null;
  let sendAndArchiveWrap = null;
  if (includeSendAndArchive) {
    sendAndArchiveWrap = doc.createElement("div");
    sendAndArchiveWrap.className = "send-archive-wrap";
    sendAndArchiveBtn = doc.createElement("div");
    sendAndArchiveBtn.setAttribute("role", "button");
    sendAndArchiveBtn.className = "T-I J-J5-Ji aoO v7 T-I-atl L3 Uo";
    sendAndArchiveBtn.textContent = "Send & Archive";
    sendAndArchiveWrap.appendChild(sendAndArchiveBtn);
    up.appendChild(sendAndArchiveWrap);
  }

  const sendGroup = doc.createElement("div");
  sendGroup.className = "dC";

  const sendBtn = doc.createElement("div");
  sendBtn.setAttribute("role", "button");
  sendBtn.className = useLegacySendClassesOnly
    ? "T-I J-J5-Ji aoO v7 T-I-atl L3"
    : "T-I J-J5-Ji aoO v7 T-I-atl L3";
  sendBtn.textContent = "Send";
  sendGroup.appendChild(sendBtn);

  let moreOptionsBtn = null;
  if (includeMoreOptions) {
    moreOptionsBtn = doc.createElement("div");
    moreOptionsBtn.setAttribute("role", "button");
    moreOptionsBtn.setAttribute("aria-haspopup", "true");
    moreOptionsBtn.setAttribute("aria-label", "More send options");
    moreOptionsBtn.className = "T-I J-J5-Ji hG T-I-atl L3";
    sendGroup.appendChild(moreOptionsBtn);
  }

  let scheduleMenuItem = null;
  if (includeInlineScheduleItem) {
    scheduleMenuItem = doc.createElement("div");
    scheduleMenuItem.setAttribute("role", "menuitem");
    scheduleMenuItem.setAttribute("selector", "scheduledSend");
    scheduleMenuItem.textContent = "Schedule send";
    sendGroup.appendChild(scheduleMenuItem);
  }

  up.appendChild(sendGroup);
  doc.body.appendChild(composeRoot);

  return {
    composeRoot,
    bodyEditable,
    iz,
    up,
    sendGroup,
    sendBtn,
    moreOptionsBtn,
    scheduleMenuItem,
    sendAndArchiveBtn,
    sendAndArchiveWrap,
  };
}

test("manifest.json is valid and references existing src files", () => {
  const manifestPath = path.join(SRC_DIR, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, "0.1.0");
  assert.ok(fs.existsSync(path.join(SRC_DIR, manifest.background.service_worker)));
  assert.ok(fs.existsSync(path.join(SRC_DIR, manifest.action.default_popup)));

  const expectedIconSizes = ["16", "32", "48", "128"];
  assert.deepEqual(Object.keys(manifest.icons), expectedIconSizes);
  assert.deepEqual(Object.keys(manifest.action.default_icon), expectedIconSizes);

  for (const iconMap of [manifest.icons, manifest.action.default_icon]) {
    for (const [sizeKey, relPath] of Object.entries(iconMap)) {
      const absPath = path.join(SRC_DIR, relPath);
      assert.ok(fs.existsSync(absPath), `Missing icon: ${relPath}`);
      const buf = fs.readFileSync(absPath);
      assert.equal(
        buf.subarray(0, 4).toString("hex"),
        "89504e47",
        `Icon ${relPath} must have PNG signature`
      );
      const expectedSize = Number(sizeKey);
      assert.equal(
        buf.readUInt32BE(16),
        expectedSize,
        `Icon ${relPath} width mismatch`
      );
      assert.equal(
        buf.readUInt32BE(20),
        expectedSize,
        `Icon ${relPath} height mismatch`
      );
    }
  }

  assert.deepEqual(manifest.content_scripts[0].js, ["schedule.js", "content.js"]);
  assert.deepEqual(manifest.content_scripts[0].css, ["content.css"]);
  for (const file of manifest.content_scripts[0].js) {
    assert.ok(fs.existsSync(path.join(SRC_DIR, file)), `Missing JS: ${file}`);
  }
  for (const file of manifest.content_scripts[0].css) {
    assert.ok(fs.existsSync(path.join(SRC_DIR, file)), `Missing CSS: ${file}`);
  }
});

test("legacy/v0.0.2 preserves all original v0.0.2 files", () => {
  const expectedFiles = [
    "manifest.json",
    "content.js",
    "background.js",
    "popup.html",
    "popup.js",
    "popup.css",
    path.join("images", "icon.png"),
  ];
  for (const rel of expectedFiles) {
    assert.ok(fs.existsSync(path.join(LEGACY_DIR, rel)), `Missing legacy file: ${rel}`);
  }
  const legacyManifest = JSON.parse(
    fs.readFileSync(path.join(LEGACY_DIR, "manifest.json"), "utf8")
  );
  assert.equal(legacyManifest.version, "0.0.2");
  const legacyContent = fs.readFileSync(
    path.join(LEGACY_DIR, "content.js"),
    "utf8"
  );
  assert.match(legacyContent, /line-through/);
});

test("applyAfterDarkState(true/false) swaps Send group & Send & Archive and restores cleanly", () => {
  const { doc } = createMockDOM();
  const fixture = buildGmailComposeFixture(doc, {
    includeMoreOptions: true,
    includeInlineScheduleItem: true,
    includeSendAndArchive: true,
  });

  contentApi.applyAfterDarkState(true, doc);

  assert.equal(fixture.sendGroup.style.display, "none");
  assert.equal(fixture.sendGroup.dataset.sadHidden, "true");
  assert.equal(fixture.sendAndArchiveWrap.style.display, "none");
  assert.equal(fixture.sendAndArchiveWrap.dataset.sadHidden, "true");

  const injected = doc.querySelector('[data-sad-schedule-btn="true"]');
  assert.ok(injected, "Schedule send button should be injected");
  assert.equal(injected.nextSibling, null);
  assert.equal(fixture.sendGroup.nextElementSibling, injected);
  assert.match(injected.textContent, /Schedule send/);
  assert.equal(injected.getAttribute("aria-label"), "Schedule send (⌘Enter)");
  assert.equal(injected.getAttribute("data-tooltip"), "Schedule send (⌘Enter)");
  assert.equal(injected.getAttribute("title"), null);

  // Calling applyAfterDarkState(true) again should be idempotent (only one button)
  contentApi.applyAfterDarkState(true, doc);
  assert.equal(doc.querySelectorAll('[data-sad-schedule-btn="true"]').length, 1);

  contentApi.applyAfterDarkState(false, doc);

  assert.equal(doc.querySelector('[data-sad-schedule-btn="true"]'), null);
  assert.equal(fixture.sendGroup.style.display, "");
  assert.equal(fixture.sendGroup.dataset.sadHidden, undefined);
  assert.equal(fixture.sendAndArchiveWrap.style.display, "");
  assert.equal(fixture.sendAndArchiveWrap.dataset.sadHidden, undefined);
});

test("clicking injected Schedule send button fires mousedown/mouseup/click on [selector='scheduledSend'] (Tier 1)", () => {
  const { doc, MockMouseEvent } = createMockDOM();
  const fixture = buildGmailComposeFixture(doc, {
    includeMoreOptions: true,
    includeInlineScheduleItem: true,
  });

  const receivedEvents = [];
  for (const type of ["mousedown", "mouseup", "click"]) {
    fixture.scheduleMenuItem.addEventListener(type, () => {
      receivedEvents.push(type);
      const modal = doc.createElement("div");
      modal.setAttribute("role", "dialog");
      modal.textContent = "Schedule send dialog";
      doc.body.appendChild(modal);
    });
  }

  contentApi.applyAfterDarkState(true, doc);
  const injected = doc.querySelector('[data-sad-schedule-btn="true"]');
  injected.dispatchEvent(new MockMouseEvent("click", { bubbles: true, cancelable: true }));

  assert.deepEqual(receivedEvents, ["mousedown", "mouseup", "click"]);
  contentApi.applyAfterDarkState(false, doc);
});

test("Tier 2 clicks .hG and waits for lazily appended [role='menuitem'] Schedule send while keeping native Send hidden", async () => {
  const { doc, MockMouseEvent } = createMockDOM();
  const fixture = buildGmailComposeFixture(doc, {
    includeMoreOptions: true,
    includeInlineScheduleItem: false,
  });

  const moreEvents = [];
  const itemEvents = [];

  fixture.moreOptionsBtn.addEventListener("click", () => {
    moreEvents.push("click");
    setTimeout(() => {
      const popup = doc.createElement("div");
      popup.setAttribute("role", "menu");
      const item = doc.createElement("div");
      item.setAttribute("role", "menuitem");
      item.textContent = "Schedule send";
      item.addEventListener("mousedown", () => itemEvents.push("mousedown"));
      item.addEventListener("mouseup", () => itemEvents.push("mouseup"));
      item.addEventListener("click", () => itemEvents.push("click"));
      popup.appendChild(item);
      doc.body.appendChild(popup);
    }, 20);
  });

  contentApi.applyAfterDarkState(true, doc);
  const injected = doc.querySelector('[data-sad-schedule-btn="true"]');
  injected.dispatchEvent(new MockMouseEvent("click", { bubbles: true, cancelable: true }));

  await new Promise((resolve) => setTimeout(resolve, 80));

  assert.deepEqual(moreEvents, ["click"]);
  assert.deepEqual(itemEvents, ["mousedown", "mouseup", "click"]);
  assert.equal(fixture.sendGroup.style.display, "none");
  assert.equal(fixture.sendGroup.style.visibility, "");
  assert.equal(fixture.sendGroup.style.position, "");

  contentApi.applyAfterDarkState(false, doc);
});

test("Cmd+Enter / Ctrl+Enter triggers Schedule send when active and passes through when inactive", () => {
  const { doc, MockKeyboardEvent } = createMockDOM();
  const fixture = buildGmailComposeFixture(doc, {
    includeMoreOptions: true,
    includeInlineScheduleItem: true,
  });

  let scheduleClicks = 0;
  fixture.scheduleMenuItem.addEventListener("click", () => {
    scheduleClicks += 1;
    const modal = doc.createElement("div");
    modal.setAttribute("role", "dialog");
    doc.body.appendChild(modal);
  });

  contentApi.applyAfterDarkState(true, doc);

  const cmdEnter = new MockKeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    metaKey: true,
    key: "Enter",
    keyCode: 13,
  });
  fixture.bodyEditable.dispatchEvent(cmdEnter);

  assert.equal(cmdEnter.defaultPrevented, true);
  assert.equal(cmdEnter.propagationStopped, true);
  assert.equal(scheduleClicks, 1);

  contentApi.applyAfterDarkState(false, doc);

  const ctrlEnterWhenOff = new MockKeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ctrlKey: true,
    key: "Enter",
    keyCode: 13,
  });
  fixture.bodyEditable.dispatchEvent(ctrlEnterWhenOff);

  assert.equal(ctrlEnterWhenOff.defaultPrevented, false);
  assert.equal(scheduleClicks, 1);
});

test("falls back to legacy strikethrough disabling when a compose lacks Schedule send controls", () => {
  const { doc, MockKeyboardEvent } = createMockDOM();
  const fixture = buildGmailComposeFixture(doc, {
    includeMoreOptions: false,
    includeInlineScheduleItem: false,
    useLegacySendClassesOnly: true,
  });

  contentApi.applyAfterDarkState(true, doc);

  assert.equal(doc.querySelector('[data-sad-schedule-btn="true"]'), null);
  assert.equal(fixture.sendBtn.classList.contains("sad-legacy-disabled"), true);
  assert.equal(fixture.sendBtn.dataset.sadLegacyDisabled, "true");

  const cmdEnter = new MockKeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    metaKey: true,
    key: "Enter",
    keyCode: 13,
  });
  fixture.bodyEditable.dispatchEvent(cmdEnter);
  assert.equal(cmdEnter.defaultPrevented, true);

  contentApi.applyAfterDarkState(false, doc);
  assert.equal(fixture.sendBtn.classList.contains("sad-legacy-disabled"), false);
  assert.equal(fixture.sendBtn.dataset.sadLegacyDisabled, undefined);
});

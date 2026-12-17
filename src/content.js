(function () {
  "use strict";

  const scheduleApi =
    (typeof globalThis !== "undefined" && globalThis.ScheduleAfterDark) ||
    (typeof require === "function" ? require("./schedule.js") : null);

  const DEFAULT_ON_TIME = scheduleApi ? scheduleApi.DEFAULT_ON_TIME : "17:00";
  const DEFAULT_OFF_TIME = scheduleApi ? scheduleApi.DEFAULT_OFF_TIME : "09:00";
  const isAfterDarkActive = scheduleApi
    ? scheduleApi.isAfterDarkActive
    : function fallbackIsAfterDarkActive() {
        return false;
      };

  const SEND_BUTTON_SELECTORS = [
    '.IZ .Up div > div[role="button"]:not(.Uo):not([aria-haspopup="true"]):not([data-sad-schedule-btn="true"]):not([class^="inboxsdk_"])',
    'div[role="button"].T-I.J-J5-Ji.aoO.v7.T-I-atl.L3:not(.Uo):not([aria-haspopup="true"]):not([data-sad-schedule-btn="true"]):not([class^="inboxsdk_"])',
  ];
  const SCHEDULE_SEND_ITEM_SELECTOR = '[selector="scheduledSend"]';
  const MORE_SEND_OPTIONS_SELECTOR =
    '.hG, [role="button"][aria-haspopup="true"]:not([data-sad-schedule-btn="true"]):not([class^="inboxsdk_"])';
  const SEND_AND_ARCHIVE_SELECTOR =
    'div[role="button"].Uo:not([aria-haspopup="true"])';
  const MODAL_SELECTOR =
    '[role="dialog"], [role="alertdialog"], [aria-modal="true"], .Kj-JD, .Kj-JD-Jh';

  const FALLBACK_DELAY_MS = 150;
  const MENU_OBSERVER_TIMEOUT_MS = 600;
  const TIME_CHECK_INTERVAL_MS = 15000;

  let currentActive = false;
  const composeStateMap = new WeakMap();
  const inFlightComposeRoots = new WeakSet();

  /**
   * Find all Gmail native Send buttons in the given root without duplicates.
   * @param {Document | Element} [root]
   * @returns {HTMLElement[]}
   */
  function findAllSendButtons(root = document) {
    if (!root || typeof root.querySelectorAll !== "function") {
      return [];
    }
    const seen = new Set();
    const results = [];
    for (const selector of SEND_BUTTON_SELECTORS) {
      const matches = root.querySelectorAll(selector);
      for (const el of matches) {
        if (!seen.has(el)) {
          seen.add(el);
          results.push(el);
        }
      }
    }
    return results;
  }

  /**
   * Resolve the nearest Gmail compose root element containing a Send button.
   * @param {HTMLElement} sendButton
   * @returns {HTMLElement | null}
   */
  function findComposeRoot(sendButton) {
    if (!sendButton) {
      return null;
    }
    if (typeof sendButton.closest === "function") {
      return (
        sendButton.closest('[role="dialog"]') ||
        sendButton.closest(".M9") ||
        sendButton.closest(".aoP") ||
        sendButton.closest(".IZ") ||
        sendButton.parentElement
      );
    }
    return sendButton.parentElement || null;
  }

  /**
   * Resolve related Gmail send toolbar controls around a native Send button.
   * @param {HTMLElement} sendButton
   */
  function resolveSendControls(sendButton) {
    const composeRoot = findComposeRoot(sendButton);
    const upCell =
      (typeof sendButton.closest === "function" && sendButton.closest(".Up")) ||
      sendButton.parentElement ||
      null;

    let moreOptionsBtn = null;
    if (
      sendButton.parentElement &&
      typeof sendButton.parentElement.querySelector === "function"
    ) {
      const candidate = sendButton.parentElement.querySelector(
        MORE_SEND_OPTIONS_SELECTOR
      );
      if (candidate && candidate !== sendButton) {
        moreOptionsBtn = candidate;
      }
    }
    if (!moreOptionsBtn && upCell && upCell !== sendButton.parentElement) {
      const candidate = upCell.querySelector(MORE_SEND_OPTIONS_SELECTOR);
      if (candidate && candidate !== sendButton) {
        moreOptionsBtn = candidate;
      }
    }

    const sendButtonGroup =
      moreOptionsBtn &&
      sendButton.parentElement &&
      moreOptionsBtn.parentElement === sendButton.parentElement
        ? sendButton.parentElement
        : sendButton;

    let sendAndArchiveBtn = null;
    if (upCell && typeof upCell.querySelector === "function") {
      const candidate = upCell.querySelector(SEND_AND_ARCHIVE_SELECTOR);
      if (candidate && candidate !== sendButton) {
        sendAndArchiveBtn = candidate;
      }
    }

    let sendAndArchiveTarget = null;
    if (sendAndArchiveBtn) {
      const parent = sendAndArchiveBtn.parentElement;
      if (
        parent &&
        parent !== upCell &&
        parent !== sendButtonGroup &&
        parent !== sendButtonGroup.parentElement
      ) {
        sendAndArchiveTarget = parent;
      } else {
        sendAndArchiveTarget = sendAndArchiveBtn;
      }
    }

    return {
      composeRoot,
      upCell,
      sendButton,
      moreOptionsBtn,
      sendButtonGroup,
      sendAndArchiveBtn,
      sendAndArchiveTarget,
    };
  }

  /**
   * Dispatch a single synthetic mouse event onto an element.
   * @param {HTMLElement} el
   * @param {string} type
   */
  function dispatchMouseEvent(el, type) {
    if (!el || typeof el.dispatchEvent !== "function") {
      return;
    }

    const rect =
      typeof el.getBoundingClientRect === "function"
        ? el.getBoundingClientRect()
        : null;
    const clientX = rect ? rect.left + rect.width / 2 : 0;
    const clientY = rect ? rect.top + rect.height / 2 : 0;

    const doc = el.ownerDocument;
    const win =
      (doc && doc.defaultView) ||
      (typeof window !== "undefined" ? window : undefined);
    const MouseEventCtor =
      (win && win.MouseEvent) ||
      (typeof MouseEvent !== "undefined" ? MouseEvent : null);

    if (MouseEventCtor) {
      const init = {
        bubbles: true,
        cancelable: true,
        button: 0,
        buttons: type === "mousedown" ? 1 : 0,
        detail:
          type === "mousedown" || type === "mouseup" || type === "click"
            ? 1
            : 0,
        clientX,
        clientY,
      };
      if (win) {
        init.view = win;
      }
      el.dispatchEvent(new MouseEventCtor(type, init));
      return;
    }

    if (typeof Event !== "undefined") {
      el.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
    }
  }

  /**
   * Simulate a full mouse sequence required by Gmail's Closure widgets.
   * @param {HTMLElement} el
   */
  function simulateClick(el) {
    if (!el) {
      return;
    }
    dispatchMouseEvent(el, "mouseover");
    dispatchMouseEvent(el, "mousedown");
    dispatchMouseEvent(el, "mouseup");
    dispatchMouseEvent(el, "click");
    dispatchMouseEvent(el, "mouseleave");
    dispatchMouseEvent(el, "mouseout");
    if (typeof el.blur === "function") {
      el.blur();
    }
  }

  /**
   * Check whether an element is connected and visually shown.
   * @param {HTMLElement} el
   * @param {Document} [doc]
   * @returns {boolean}
   */
  function isElementVisible(el, doc = document) {
    if (!el || el.isConnected === false) {
      return false;
    }

    const ownerDoc = el.ownerDocument || doc;
    const win =
      (ownerDoc && ownerDoc.defaultView) ||
      (typeof window !== "undefined" ? window : null);

    let current = el;
    while (current && current.nodeType === 1) {
      if (current.hidden) {
        return false;
      }
      if (
        typeof current.hasAttribute === "function" &&
        current.hasAttribute("hidden")
      ) {
        return false;
      }
      if (win && typeof win.getComputedStyle === "function") {
        const computed = win.getComputedStyle(current);
        if (
          computed &&
          (computed.display === "none" ||
            computed.visibility === "hidden" ||
            computed.opacity === "0")
        ) {
          return false;
        }
      } else if (
        current.style &&
        (current.style.display === "none" ||
          current.style.visibility === "hidden" ||
          current.style.opacity === "0")
      ) {
        return false;
      }
      current = current.parentElement;
    }

    if (typeof el.getBoundingClientRect === "function") {
      const rect = el.getBoundingClientRect();
      const bodyRect =
        ownerDoc &&
        ownerDoc.body &&
        typeof ownerDoc.body.getBoundingClientRect === "function"
          ? ownerDoc.body.getBoundingClientRect()
          : null;
      const hasLayoutEngine = Boolean(
        bodyRect && (bodyRect.width > 0 || bodyRect.height > 0)
      );
      if (hasLayoutEngine && rect && rect.width <= 0 && rect.height <= 0) {
        return false;
      }
    }

    return true;
  }

  /**
   * Locate Gmail's Schedule send menu item either within composeRoot or globally.
   * @param {HTMLElement | null} composeRoot
   * @param {boolean} [allowGlobalFallback]
   * @param {Document} [doc]
   * @returns {HTMLElement | null}
   */
  function findScheduleSendMenuItem(
    composeRoot,
    allowGlobalFallback = false,
    doc = document
  ) {
    if (composeRoot && typeof composeRoot.querySelector === "function") {
      const scoped = composeRoot.querySelector(SCHEDULE_SEND_ITEM_SELECTOR);
      if (scoped) {
        return scoped;
      }
    }

    if (!allowGlobalFallback || !doc || typeof doc.querySelectorAll !== "function") {
      return null;
    }

    const globalMatches = doc.querySelectorAll(SCHEDULE_SEND_ITEM_SELECTOR);
    for (const candidate of globalMatches) {
      if (isElementVisible(candidate, doc)) {
        return candidate;
      }
    }
    if (globalMatches.length > 0) {
      return globalMatches[0];
    }

    const menuItems = doc.querySelectorAll('[role="menuitem"]');
    for (const item of menuItems) {
      if (
        isElementVisible(item, doc) &&
        /schedule\s*send/i.test(item.textContent || "")
      ) {
        return item;
      }
    }

    return null;
  }

  function findVisibleScheduleSendMenuItem(doc = document) {
    if (!doc || typeof doc.querySelectorAll !== "function") {
      return null;
    }
    const selectorMatches = doc.querySelectorAll(SCHEDULE_SEND_ITEM_SELECTOR);
    for (const candidate of selectorMatches) {
      if (isElementVisible(candidate, doc)) {
        return candidate;
      }
    }
    const menuItems = doc.querySelectorAll('[role="menuitem"]');
    for (const item of menuItems) {
      if (
        isElementVisible(item, doc) &&
        /schedule\s*send/i.test(item.textContent || "")
      ) {
        return item;
      }
    }
    return null;
  }

  function snapshotVisibleModals(doc = document) {
    const visible = new Set();
    if (!doc || typeof doc.querySelectorAll !== "function") {
      return visible;
    }
    for (const node of doc.querySelectorAll(MODAL_SELECTOR)) {
      if (isElementVisible(node, doc)) {
        visible.add(node);
      }
    }
    return visible;
  }

  function hasNewVisibleModal(doc, beforeSet) {
    if (!doc || typeof doc.querySelectorAll !== "function") {
      return false;
    }
    for (const node of doc.querySelectorAll(MODAL_SELECTOR)) {
      if (!beforeSet.has(node) && isElementVisible(node, doc)) {
        return true;
      }
    }
    return false;
  }

  function hideElement(el) {
    if (!el || !el.style) {
      return;
    }
    if (el.dataset.sadHidden !== "true") {
      el.dataset.sadPrevDisplay = el.style.display || "";
      el.dataset.sadHidden = "true";
    }
    el.style.setProperty("display", "none", "important");
  }

  function restoreHiddenElement(el) {
    if (!el || !el.style) {
      return;
    }
    if (el.dataset.sadTempOverlay === "true") {
      el.style.removeProperty("visibility");
      el.style.removeProperty("position");
      el.style.removeProperty("pointer-events");
      delete el.dataset.sadTempOverlay;
    }
    const prevDisplay = el.dataset.sadPrevDisplay;
    if (prevDisplay) {
      el.style.display = prevDisplay;
    } else {
      el.style.removeProperty("display");
    }
    delete el.dataset.sadHidden;
    delete el.dataset.sadPrevDisplay;
  }

  /**
   * Tier 2 fallback: open the More send options dropdown silently and click Schedule send.
   * @param {ReturnType<typeof resolveSendControls>} controls
   * @param {() => boolean} isStillActiveFn
   * @param {Document} [doc]
   * @returns {boolean}
   */
  function triggerViaMoreOptionsMenu(controls, isStillActiveFn, doc = document) {
    if (!controls || !controls.moreOptionsBtn) {
      return false;
    }
    const rootKey = controls.composeRoot || controls.sendButton;
    if (inFlightComposeRoots.has(rootKey)) {
      return false;
    }
    inFlightComposeRoots.add(rootKey);

    const group = controls.sendButtonGroup;
    if (group && group.style) {
      group.dataset.sadTempOverlay = "true";
      group.style.setProperty("display", "inline-flex", "important");
      group.style.setProperty("visibility", "hidden", "important");
      group.style.setProperty("position", "fixed", "important");
      group.style.setProperty("pointer-events", "none", "important");
    }

    let cleanedUp = false;
    let observer = null;
    let timeoutId = null;

    function cleanup() {
      if (cleanedUp) {
        return;
      }
      cleanedUp = true;
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      inFlightComposeRoots.delete(rootKey);

      if (group && group.style) {
        group.style.removeProperty("visibility");
        group.style.removeProperty("position");
        group.style.removeProperty("pointer-events");
        delete group.dataset.sadTempOverlay;

        const stillActive =
          typeof isStillActiveFn === "function"
            ? isStillActiveFn()
            : currentActive;
        if (stillActive) {
          group.dataset.sadHidden = "true";
          group.style.setProperty("display", "none", "important");
        } else {
          restoreHiddenElement(group);
        }
      }
    }

    simulateClick(controls.moreOptionsBtn);

    const immediate = findVisibleScheduleSendMenuItem(doc);
    if (immediate) {
      simulateClick(immediate);
      cleanup();
      return true;
    }

    const win =
      (doc && doc.defaultView) ||
      (typeof window !== "undefined" ? window : null);
    const MutationObserverCtor =
      (win && win.MutationObserver) ||
      (typeof MutationObserver !== "undefined" ? MutationObserver : null);

    if (MutationObserverCtor && (doc.body || doc.documentElement)) {
      observer = new MutationObserverCtor(() => {
        const match = findVisibleScheduleSendMenuItem(doc);
        if (match) {
          simulateClick(match);
          cleanup();
        }
      });
      observer.observe(doc.body || doc.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["style", "class", "hidden", "aria-hidden"],
      });
    }

    timeoutId = setTimeout(cleanup, MENU_OBSERVER_TIMEOUT_MS);
    return true;
  }

  /**
   * Trigger Gmail's native Schedule send flow (Tier 1 direct, Tier 2 menu fallback).
   * @param {ReturnType<typeof resolveSendControls>} controls
   * @param {() => boolean} isStillActiveFn
   * @param {Document} [doc]
   * @returns {boolean}
   */
  function triggerNativeScheduleSend(controls, isStillActiveFn, doc = document) {
    if (!controls) {
      return false;
    }
    const rootKey = controls.composeRoot || controls.sendButton;
    if (inFlightComposeRoots.has(rootKey)) {
      return false;
    }

    const scheduleItem = findScheduleSendMenuItem(
      controls.composeRoot,
      false,
      doc
    );
    if (scheduleItem) {
      const beforeModals = snapshotVisibleModals(doc);
      simulateClick(scheduleItem);

      if (controls.moreOptionsBtn) {
        inFlightComposeRoots.add(rootKey);
        setTimeout(() => {
          inFlightComposeRoots.delete(rootKey);
          if (!hasNewVisibleModal(doc, beforeModals)) {
            triggerViaMoreOptionsMenu(controls, isStillActiveFn, doc);
          }
        }, FALLBACK_DELAY_MS);
      }
      return true;
    }

    if (controls.moreOptionsBtn) {
      return triggerViaMoreOptionsMenu(controls, isStillActiveFn, doc);
    }

    return false;
  }

  function isNonTransparentColor(value) {
    if (typeof value !== "string") {
      return false;
    }
    const normalized = value.trim().toLowerCase();
    return (
      normalized !== "" &&
      normalized !== "transparent" &&
      normalized !== "rgba(0, 0, 0, 0)"
    );
  }

  function applySampledButtonTheme(targetBtn, sendButton, doc = document) {
    const win =
      (doc && doc.defaultView) ||
      (typeof window !== "undefined" ? window : null);
    if (!win || typeof win.getComputedStyle !== "function" || !targetBtn.style) {
      return;
    }

    const computed = win.getComputedStyle(sendButton);
    if (!computed) {
      return;
    }

    if (isNonTransparentColor(computed.backgroundColor)) {
      targetBtn.style.setProperty("--sad-bg", computed.backgroundColor);
    }
    if (isNonTransparentColor(computed.color)) {
      targetBtn.style.setProperty("--sad-fg", computed.color);
    }
    const heightPx = parseFloat(computed.height);
    if (!Number.isNaN(heightPx) && heightPx >= 28) {
      targetBtn.style.setProperty("--sad-height", computed.height);
    }
    const radiusPx = parseFloat(computed.borderRadius);
    if (!Number.isNaN(radiusPx) && radiusPx > 0) {
      targetBtn.style.setProperty("--sad-radius", computed.borderRadius);
    }
    if (computed.fontFamily && computed.fontFamily.trim() !== "") {
      targetBtn.style.setProperty("--sad-font-family", computed.fontFamily);
    }
    const fontSizePx = parseFloat(computed.fontSize);
    if (!Number.isNaN(fontSizePx) && fontSizePx > 0) {
      targetBtn.style.setProperty("--sad-font-size", computed.fontSize);
    }
    if (computed.fontWeight && String(computed.fontWeight).trim() !== "") {
      targetBtn.style.setProperty("--sad-font-weight", computed.fontWeight);
    }
  }

  function createScheduleSendIcon(doc = document) {
    const svgNs = "http://www.w3.org/2000/svg";
    const svg =
      typeof doc.createElementNS === "function"
        ? doc.createElementNS(svgNs, "svg")
        : doc.createElement("svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", "sad-schedule-send-icon");

    const createPath = (d) => {
      const path =
        typeof doc.createElementNS === "function"
          ? doc.createElementNS(svgNs, "path")
          : doc.createElement("path");
      path.setAttribute("d", d);
      return path;
    };

    svg.appendChild(
      createPath(
        "M2 4l18.2 7.67A6.48 6.48 0 0 0 16.5 10.5a6.5 6.5 0 0 0-6.28 8.15L2 20v-6l9-2-9-2V4z"
      )
    );
    svg.appendChild(
      createPath(
        "M16.5 12a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zm0 1.3a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4z"
      )
    );
    svg.appendChild(
      createPath("M16 14.3h1v2.1l1.7 1-.5.85L16 16.95V14.3z")
    );

    return svg;
  }

  /**
   * Create the Gmail-styled Schedule send replacement button.
   * Must be called BEFORE hiding the native Send button group so computed styles are intact.
   * @param {HTMLElement} sendButton
   * @param {ReturnType<typeof resolveSendControls>} controls
   * @param {() => boolean} isStillActiveFn
   * @param {Document} [doc]
   * @returns {HTMLElement}
   */
  function createScheduleSendButton(
    sendButton,
    controls,
    isStillActiveFn,
    doc = document
  ) {
    const btn = doc.createElement("div");
    btn.setAttribute("role", "button");
    btn.setAttribute("tabindex", "0");
    btn.className = "sad-schedule-send-btn";
    btn.dataset.sadScheduleBtn = "true";

    applySampledButtonTheme(btn, sendButton, doc);

    const nav =
      (doc && doc.defaultView && doc.defaultView.navigator) ||
      (typeof navigator !== "undefined" ? navigator : null);
    const isMac = nav
      ? /mac/i.test(nav.platform || "") || /mac/i.test(nav.userAgent || "")
      : false;
    const tooltipText = `Schedule send (${isMac ? "⌘Enter" : "Ctrl+Enter"})`;
    btn.setAttribute("aria-label", tooltipText);
    btn.setAttribute("data-tooltip", tooltipText);

    btn.appendChild(createScheduleSendIcon(doc));

    const labelSpan = doc.createElement("span");
    labelSpan.textContent = "Schedule send";
    btn.appendChild(labelSpan);

    btn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      triggerNativeScheduleSend(controls, isStillActiveFn, doc);
    });

    btn.addEventListener("keydown", (event) => {
      if (
        event.key === "Enter" ||
        event.key === " " ||
        event.keyCode === 13 ||
        event.keyCode === 32
      ) {
        event.preventDefault();
        event.stopPropagation();
        triggerNativeScheduleSend(controls, isStillActiveFn, doc);
      }
    });

    return btn;
  }

  function ensureComposeKeydownInterceptor(
    composeRoot,
    controls,
    mode,
    isStillActiveFn,
    doc = document
  ) {
    if (!composeRoot) {
      return;
    }
    let state = composeStateMap.get(composeRoot);
    if (!state) {
      state = {
        mode,
        controls,
        listenerAttached: false,
      };
      composeStateMap.set(composeRoot, state);
    } else {
      state.mode = mode;
      state.controls = controls;
    }

    if (!state.listenerAttached && typeof composeRoot.addEventListener === "function") {
      state.listenerAttached = true;
      composeRoot.addEventListener(
        "keydown",
        (event) => {
          const latestState = composeStateMap.get(composeRoot);
          if (!currentActive || !latestState || latestState.mode === "off") {
            return;
          }
          const isShortcut =
            (event.ctrlKey || event.metaKey) &&
            (event.key === "Enter" || event.keyCode === 13);
          if (!isShortcut) {
            return;
          }

          event.preventDefault();
          event.stopPropagation();
          if (typeof event.stopImmediatePropagation === "function") {
            event.stopImmediatePropagation();
          }

          if (latestState.mode === "schedule") {
            triggerNativeScheduleSend(latestState.controls, isStillActiveFn, doc);
          }
        },
        true
      );
    }
  }

  function insertAfterElement(referenceNode, newNode) {
    if (typeof referenceNode.insertAdjacentElement === "function") {
      referenceNode.insertAdjacentElement("afterend", newNode);
      return;
    }
    if (referenceNode.parentNode) {
      referenceNode.parentNode.insertBefore(newNode, referenceNode.nextSibling);
    }
  }

  /**
   * Apply or revert the Schedule send replacement across all compose windows in doc.
   * @param {boolean} active
   * @param {Document} [doc]
   */
  function applyAfterDarkState(active, doc = document) {
    currentActive = Boolean(active);
    const isStillActiveFn = () => currentActive;

    if (!doc || typeof doc.querySelectorAll !== "function") {
      return;
    }

    if (currentActive) {
      const sendButtons = findAllSendButtons(doc);
      for (const sendButton of sendButtons) {
        const controls = resolveSendControls(sendButton);
        const supportsScheduleSend = Boolean(
          findScheduleSendMenuItem(controls.composeRoot, false, doc) ||
            controls.moreOptionsBtn
        );

        if (supportsScheduleSend) {
          if (sendButton.dataset.sadLegacyDisabled === "true") {
            sendButton.classList.remove("sad-legacy-disabled");
            delete sendButton.dataset.sadLegacyDisabled;
          }

          ensureComposeKeydownInterceptor(
            controls.composeRoot,
            controls,
            "schedule",
            isStillActiveFn,
            doc
          );

          const nextEl = controls.sendButtonGroup.nextElementSibling;
          const alreadySwapped =
            nextEl &&
            nextEl.dataset &&
            nextEl.dataset.sadScheduleBtn === "true" &&
            controls.sendButtonGroup.dataset.sadHidden === "true";

          if (alreadySwapped) {
            if (controls.sendAndArchiveTarget) {
              hideElement(controls.sendAndArchiveTarget);
            }
            continue;
          }

          const scheduleBtn = createScheduleSendButton(
            sendButton,
            controls,
            isStillActiveFn,
            doc
          );
          insertAfterElement(controls.sendButtonGroup, scheduleBtn);
          hideElement(controls.sendButtonGroup);
          if (controls.sendAndArchiveTarget) {
            hideElement(controls.sendAndArchiveTarget);
          }
        } else {
          sendButton.classList.add("sad-legacy-disabled");
          sendButton.dataset.sadLegacyDisabled = "true";
          ensureComposeKeydownInterceptor(
            controls.composeRoot,
            controls,
            "block",
            isStillActiveFn,
            doc
          );
        }
      }
      return;
    }

    for (const injectedBtn of doc.querySelectorAll(
      '[data-sad-schedule-btn="true"]'
    )) {
      injectedBtn.remove();
    }

    for (const hiddenEl of doc.querySelectorAll('[data-sad-hidden="true"]')) {
      restoreHiddenElement(hiddenEl);
    }

    for (const disabledEl of doc.querySelectorAll(
      '[data-sad-legacy-disabled="true"]'
    )) {
      disabledEl.classList.remove("sad-legacy-disabled");
      delete disabledEl.dataset.sadLegacyDisabled;
    }

    for (const sendButton of findAllSendButtons(doc)) {
      const composeRoot = findComposeRoot(sendButton);
      if (composeRoot && composeStateMap.has(composeRoot)) {
        composeStateMap.get(composeRoot).mode = "off";
      }
    }
  }

  function isOwnScheduleButtonNode(node) {
    return (
      node &&
      node.nodeType === 1 &&
      typeof node.getAttribute === "function" &&
      node.getAttribute("data-sad-schedule-btn") === "true"
    );
  }

  function isOwnMutationBatch(mutations) {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes || []) {
        if (!isOwnScheduleButtonNode(node)) {
          return false;
        }
      }
      for (const node of mutation.removedNodes || []) {
        if (!isOwnScheduleButtonNode(node)) {
          return false;
        }
      }
    }
    return true;
  }

  function initialize() {
    const state = {
      onTime: DEFAULT_ON_TIME,
      offTime: DEFAULT_OFF_TIME,
      manualOverride: false,
    };

    function applyFromState() {
      const active = isAfterDarkActive(
        state.onTime,
        state.offTime,
        state.manualOverride
      );
      applyAfterDarkState(active, document);
    }

    function loadSettings() {
      if (
        typeof chrome === "undefined" ||
        !chrome.storage ||
        !chrome.storage.sync
      ) {
        applyFromState();
        return;
      }
      chrome.storage.sync.get(
        ["onTime", "offTime", "manualOverride"],
        (data) => {
          state.onTime = data.onTime || DEFAULT_ON_TIME;
          state.offTime = data.offTime || DEFAULT_OFF_TIME;
          state.manualOverride = Boolean(data.manualOverride);
          applyFromState();
        }
      );
    }

    loadSettings();

    let rafScheduled = false;
    const scheduleRafUpdate = () => {
      if (rafScheduled) {
        return;
      }
      rafScheduled = true;
      const scheduleFn =
        typeof requestAnimationFrame === "function"
          ? requestAnimationFrame
          : (cb) => setTimeout(cb, 16);
      scheduleFn(() => {
        rafScheduled = false;
        applyFromState();
      });
    };

    if (typeof MutationObserver !== "undefined" && document.body) {
      const observer = new MutationObserver((mutations) => {
        if (isOwnMutationBatch(mutations)) {
          return;
        }
        scheduleRafUpdate();
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true,
      });
    }

    setInterval(applyFromState, TIME_CHECK_INTERVAL_MS);

    if (
      typeof chrome !== "undefined" &&
      chrome.storage &&
      chrome.storage.onChanged
    ) {
      chrome.storage.onChanged.addListener(() => {
        loadSettings();
      });
    }
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      SEND_BUTTON_SELECTORS,
      SCHEDULE_SEND_ITEM_SELECTOR,
      MORE_SEND_OPTIONS_SELECTOR,
      SEND_AND_ARCHIVE_SELECTOR,
      MODAL_SELECTOR,
      findAllSendButtons,
      findComposeRoot,
      resolveSendControls,
      simulateClick,
      isElementVisible,
      findScheduleSendMenuItem,
      triggerNativeScheduleSend,
      triggerViaMoreOptionsMenu,
      createScheduleSendButton,
      applyAfterDarkState,
      isOwnMutationBatch,
      initialize,
    };
  } else if (typeof document !== "undefined") {
    if (document.body) {
      initialize();
    } else {
      document.addEventListener("DOMContentLoaded", initialize, { once: true });
    }
  }
})();

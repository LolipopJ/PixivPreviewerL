import assert from "node:assert/strict";
import test from "node:test";

import { mountNativeDock } from "../src/native-dock.ts";

test("mountNativeDock ignores unrelated mutations, tracks xds-dock windows, and keeps compact launcher sizing", () => {
  const origMutationObserver = globalThis.MutationObserver;
  const origCSSStyleSheet = globalThis.CSSStyleSheet;
  const observers = [];
  const resizeObservers = [];

  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.disconnected = false;
      observers.push(this);
    }
    observe(target, options) {
      this.target = target;
      this.options = options;
    }
    disconnect() {
      this.disconnected = true;
    }
  }

  class FakeResizeObserver {
    constructor(cb) {
      this.cb = cb;
      this.disconnected = false;
      resizeObservers.push(this);
    }
    observe(target) {
      this.target = target;
    }
    disconnect() {
      this.disconnected = true;
    }
  }

  globalThis.MutationObserver = FakeMutationObserver;
  globalThis.CSSStyleSheet = class {
    replaceSync() {}
  };

  const makeStyle = () => {
    const map = new Map();
    let removeCalls = 0;
    return {
      get removeCalls() {
        return removeCalls;
      },
      getPropertyValue(name) {
        return map.get(name) ?? "";
      },
      setProperty(name, value) {
        map.set(name, value);
      },
      removeProperty(name) {
        removeCalls += 1;
        map.delete(name);
      },
    };
  };

  const dockNode = {
    nodeType: 1,
    isConnected: true,
    matches: (selector) => selector.includes("xds-dock"),
    closest: (selector) => (selector.includes("xds-dock") ? dockNode : null),
    querySelector: () => null,
  };

  const makeDockWindow = ({ top, width = 52, height = 52, closed = true }) => ({
    nodeType: 1,
    isConnected: true,
    closed,
    hasAttribute(name) {
      return name === "data-closed" ? this.closed : false;
    },
    matches(selector) {
      return selector.includes("xds-dock-window");
    },
    closest(selector) {
      return selector.includes("xds-dock-window") ? this : null;
    },
    querySelector() {
      return null;
    },
    getBoundingClientRect() {
      return {
        top: this.top,
        bottom: this.top + this.height,
        left: 980 - this.width,
        right: 980,
        width: this.width,
        height: this.height,
      };
    },
    top,
    width,
    height,
  });

  const chatWindow = makeDockWindow({ top: 700, closed: true });
  const grokWindow = makeDockWindow({ top: 580, closed: true });
  const activeWindows = [chatWindow];

  const rootStyle = makeStyle();
  const root = {
    dataset: {},
    style: rootStyle,
    contains() {
      return false;
    },
  };

  const doc = {
    documentElement: { clientWidth: 1000, clientHeight: 800 },
    body: {},
    createElement() {
      return { textContent: "" };
    },
    querySelectorAll(selector) {
      if (selector === '[data-slot="xds-dock"]') return [dockNode];
      if (selector === '[data-slot="xds-dock"] [data-slot="xds-dock-window"]') {
        return activeWindows;
      }
      return [];
    },
  };

  const timers = [];
  const page = new EventTarget();
  Object.assign(page, {
    location: { href: "https://x.com/home" },
    history: {
      pushState() {},
      replaceState() {},
    },
    ResizeObserver: FakeResizeObserver,
    getComputedStyle(el) {
      return {
        visibility: "visible",
        backgroundColor: el.closed ? "rgb(20, 20, 20)" : "rgb(0, 0, 0)",
        borderRadius: el.closed ? "26px" : "16px",
        color: "rgb(255, 255, 255)",
        boxShadow: "rgba(0, 0, 0, 0.4) 0px 4px 20px 0px",
      };
    },
    setTimeout(cb) {
      timers.push(cb);
      return timers.length;
    },
    clearTimeout() {},
  });

  const host = {
    root: { ownerDocument: doc, host: root },
    dockRoot: { ownerDocument: doc, adoptedStyleSheets: [], append() {} },
  };

  try {
    const dock = mountNativeDock(host, page);
    assert.equal(root.dataset.dockPlacement, "native");
    assert.equal(rootStyle.getPropertyValue("--dock-right"), "20px");
    assert.equal(rootStyle.getPropertyValue("--dock-bottom"), "112px");
    assert.equal(rootStyle.getPropertyValue("--dock-size"), "52px");
    assert.equal(rootStyle.getPropertyValue("--dock-radius"), "26px");
    assert.equal(rootStyle.getPropertyValue("--dock-bg"), "rgb(20, 20, 20)");

    const bodyObserver = observers.find((o) => o.target === doc.body);
    assert.ok(bodyObserver);

    // Unrelated timeline mutation should be ignored while chatWindow is connected
    const tweetNode = {
      nodeType: 1,
      matches: () => false,
      closest: () => null,
      querySelector: () => null,
    };
    bodyObserver.cb([
      { target: tweetNode, addedNodes: [tweetNode], removedNodes: [] },
    ]);
    assert.equal(timers.length, 0);

    // Mounting a higher Grok window must schedule a resync even though chatWindow is still connected
    activeWindows.push(grokWindow);
    bodyObserver.cb([
      { target: tweetNode, addedNodes: [grokWindow], removedNodes: [] },
    ]);
    assert.equal(timers.length, 1);
    timers.shift()();
    assert.equal(rootStyle.getPropertyValue("--dock-bottom"), "232px");

    // Expanding Grok moves the dock above it while keeping compact size/radius from closed chatWindow
    grokWindow.closed = false;
    grokWindow.top = 300;
    grokWindow.width = 400;
    grokWindow.height = 500;
    dock.sync();
    assert.equal(rootStyle.getPropertyValue("--dock-bottom"), "512px");
    assert.equal(rootStyle.getPropertyValue("--dock-size"), "52px");
    assert.equal(rootStyle.getPropertyValue("--dock-radius"), "26px");
    assert.equal(rootStyle.getPropertyValue("--dock-bg"), "rgb(20, 20, 20)");

    // When all windows are expanded, clear --dock-size/--dock-radius back to CSS defaults
    chatWindow.closed = false;
    chatWindow.width = 360;
    chatWindow.height = 480;
    dock.sync();
    assert.equal(rootStyle.getPropertyValue("--dock-size"), "");
    assert.equal(rootStyle.getPropertyValue("--dock-radius"), "");

    // ResizeObserver on the active window triggers resync
    const activeResizeObserver = resizeObservers.at(-1);
    assert.equal(activeResizeObserver.target, grokWindow);
    activeResizeObserver.cb();
    assert.equal(timers.length, 1);
    timers.shift()();

    // Missing anchor removes properties once without redundant writes on repeated syncs
    activeWindows.length = 0;
    dock.sync();
    const removesAfterFirst = rootStyle.removeCalls;
    assert.equal(root.dataset.dockPlacement, "default");
    dock.sync();
    assert.equal(rootStyle.removeCalls, removesAfterFirst);

    dock.disconnect();
    assert.equal(bodyObserver.disconnected, true);
    assert.equal(
      resizeObservers.every((o) => o.disconnected),
      true
    );
  } finally {
    globalThis.MutationObserver = origMutationObserver;
    globalThis.CSSStyleSheet = origCSSStyleSheet;
  }
});

test("mountNativeDock re-attaches to the same xds-dock window when hidden and shown via attributes", () => {
  const origMutationObserver = globalThis.MutationObserver;
  const origCSSStyleSheet = globalThis.CSSStyleSheet;
  const observers = [];
  const resizeObservers = [];

  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.targets = [];
      this.disconnected = false;
      observers.push(this);
    }
    observe(target, options) {
      this.targets.push(target);
      this.options = options;
    }
    disconnect() {
      this.disconnected = true;
    }
  }

  class FakeResizeObserver {
    constructor(cb) {
      this.cb = cb;
      this.targets = [];
      this.disconnected = false;
      resizeObservers.push(this);
    }
    observe(target) {
      this.targets.push(target);
    }
    disconnect() {
      this.disconnected = true;
    }
  }

  globalThis.MutationObserver = FakeMutationObserver;
  globalThis.CSSStyleSheet = class {
    replaceSync() {}
  };

  const rootStyleMap = new Map();
  const root = {
    dataset: {},
    style: {
      getPropertyValue(name) {
        return rootStyleMap.get(name) ?? "";
      },
      setProperty(name, value) {
        rootStyleMap.set(name, value);
      },
      removeProperty(name) {
        rootStyleMap.delete(name);
      },
    },
    contains() {
      return false;
    },
  };

  let visible = true;
  const dockNode = {
    nodeType: 1,
    isConnected: true,
    matches: (selector) => selector.includes("xds-dock"),
    closest: (selector) => (selector.includes("xds-dock") ? dockNode : null),
    querySelector: () => null,
  };
  const grokWindow = {
    nodeType: 1,
    isConnected: true,
    hasAttribute: (name) => name === "data-closed",
    matches: (selector) => selector.includes("xds-dock-window"),
    closest: (selector) =>
      selector.includes("xds-dock-window") ? grokWindow : null,
    querySelector: () => null,
    getBoundingClientRect() {
      return visible
        ? {
            top: 620,
            bottom: 672,
            left: 900,
            right: 952,
            width: 52,
            height: 52,
          }
        : { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 };
    },
  };

  const doc = {
    documentElement: { clientWidth: 1000, clientHeight: 800 },
    body: {},
    createElement() {
      return { textContent: "" };
    },
    querySelectorAll(selector) {
      if (selector === '[data-slot="xds-dock"]') return [dockNode];
      if (selector === '[data-slot="xds-dock"] [data-slot="xds-dock-window"]') {
        return [grokWindow];
      }
      return [];
    },
  };

  const timers = [];
  const page = new EventTarget();
  Object.assign(page, {
    location: { href: "https://x.com/home" },
    history: { pushState() {}, replaceState() {} },
    ResizeObserver: FakeResizeObserver,
    getComputedStyle() {
      return {
        visibility: visible ? "visible" : "hidden",
        backgroundColor: "rgb(20, 20, 20)",
        borderRadius: "26px",
        color: "rgb(255, 255, 255)",
        boxShadow: "none",
      };
    },
    setTimeout(cb) {
      timers.push(cb);
      return timers.length;
    },
    clearTimeout() {},
  });

  const host = {
    root: { ownerDocument: doc, host: root },
    dockRoot: { ownerDocument: doc, adoptedStyleSheets: [], append() {} },
  };

  try {
    const dock = mountNativeDock(host, page);
    assert.equal(root.dataset.dockPlacement, "native");
    assert.equal(rootStyleMap.get("--dock-bottom"), "192px");

    const bodyObserver = observers.find((o) => o.targets.includes(doc.body));
    const dockObserver = observers.find((o) => o.targets.includes(dockNode));
    assert.ok(bodyObserver);
    assert.ok(dockObserver);
    assert.ok(dockObserver.options.attributeFilter.includes("data-closed"));
    assert.ok(dockObserver.options.attributeFilter.includes("aria-expanded"));

    // Hide the same floating window via style/hidden without removing it from DOM
    visible = false;
    dockObserver.cb([{ type: "attributes", target: grokWindow }]);
    assert.equal(timers.length, 1);
    timers.shift()();
    assert.equal(root.dataset.dockPlacement, "default");
    assert.equal(rootStyleMap.get("--dock-bottom"), "48px");
    assert.equal(dockObserver.disconnected, false);

    // Unrelated timeline mutations remain ignored while the floating window is hidden
    const tweetNode = {
      nodeType: 1,
      matches: () => false,
      closest: () => null,
      querySelector: () => null,
    };
    bodyObserver.cb([
      { target: tweetNode, addedNodes: [tweetNode], removedNodes: [] },
    ]);
    assert.equal(timers.length, 0);

    // Show the exact same window again via attribute change (no DOM insertion)
    visible = true;
    dockObserver.cb([{ type: "attributes", target: grokWindow }]);
    assert.equal(timers.length, 1);
    timers.shift()();
    assert.equal(root.dataset.dockPlacement, "native");
    assert.equal(rootStyleMap.get("--dock-bottom"), "192px");

    dock.disconnect();
    assert.equal(bodyObserver.disconnected, true);
    assert.equal(dockObserver.disconnected, true);
    assert.equal(
      resizeObservers.every((o) => o.disconnected),
      true
    );
  } finally {
    globalThis.MutationObserver = origMutationObserver;
    globalThis.CSSStyleSheet = origCSSStyleSheet;
  }
});

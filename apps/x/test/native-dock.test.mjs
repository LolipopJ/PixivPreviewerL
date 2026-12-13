import assert from "node:assert/strict";
import test from "node:test";

import { mountNativeDock } from "../src/native-dock.ts";

test("mountNativeDock ignores unrelated mutations but resyncs when a higher floating drawer mounts", () => {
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

  const makeDrawerButton = (testId, top) => ({
    nodeType: 1,
    isConnected: true,
    matches(selector) {
      return selector.includes(testId);
    },
    closest(selector) {
      return selector.includes(testId) ? this : null;
    },
    querySelector() {
      return null;
    },
    getBoundingClientRect() {
      return {
        top,
        bottom: top + 48,
        left: 900,
        right: 948,
        width: 48,
        height: 48,
      };
    },
  });

  const dmButton = makeDrawerButton("DMDrawer", 700);
  const grokButton = makeDrawerButton("GrokDrawer", 580);
  const activeButtons = [dmButton];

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
    querySelectorAll() {
      return activeButtons;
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
    getComputedStyle() {
      return {
        visibility: "visible",
        backgroundColor: "rgb(15, 20, 25)",
        borderRadius: "9999px",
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
    assert.equal(rootStyle.getPropertyValue("--dock-bottom"), "112px");

    const bodyObserver = observers.find((o) => o.target === doc.body);
    assert.ok(bodyObserver);

    // Unrelated timeline mutation should be ignored while dmButton is connected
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

    // Mounting a higher GrokDrawer must schedule a resync even though dmButton is still connected
    activeButtons.push(grokButton);
    bodyObserver.cb([
      { target: tweetNode, addedNodes: [grokButton], removedNodes: [] },
    ]);
    assert.equal(timers.length, 1);
    timers.shift()();
    assert.equal(rootStyle.getPropertyValue("--dock-bottom"), "232px");

    // ResizeObserver on the active anchor triggers resync
    const activeResizeObserver = resizeObservers.at(-1);
    assert.equal(activeResizeObserver.target, grokButton);
    activeResizeObserver.cb();
    assert.equal(timers.length, 1);
    timers.shift()();

    // Missing anchor removes properties once without redundant writes on repeated syncs
    activeButtons.length = 0;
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

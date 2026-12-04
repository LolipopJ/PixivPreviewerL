import assert from "node:assert/strict";
import test from "node:test";

import { createUiHost } from "../src/host/index.ts";

function createFakeDocument() {
  function makeNode(tag) {
    const children = [];
    const attrs = new Map();
    const styles = new Map();
    const node = {
      tagName: tag.toUpperCase(),
      children,
      dataset: {},
      style: {
        setProperty(name, value) {
          styles.set(name, value);
        },
        getPropertyValue(name) {
          return styles.get(name) ?? "";
        },
      },
      isConnected: true,
      setAttribute(name, value) {
        attrs.set(name, String(value));
      },
      getAttribute(name) {
        return attrs.get(name) ?? null;
      },
      append(...items) {
        children.push(...items);
      },
      querySelector(selector) {
        if (selector === "svg" && node._svg) return node._svg;
        return null;
      },
      attachShadow() {
        const root = {
          host: node,
          ownerDocument: doc,
          adoptedStyleSheets: [],
          children: [],
          append(...items) {
            this.children.push(...items);
          },
        };
        node.shadowRoot = root;
        return root;
      },
    };
    Object.defineProperty(node, "innerHTML", {
      set(html) {
        node._html = html;
        if (/<svg[\s>]/i.test(html)) node._svg = makeNode("svg");
      },
      get() {
        return node._html ?? "";
      },
    });
    return node;
  }

  const doc = {
    body: makeNode("body"),
    createElement: (tag) => makeNode(tag),
  };
  return doc;
}

test("mounts dock buttons in an inline host shadow root", () => {
  const OriginalCSSStyleSheet = globalThis.CSSStyleSheet;
  globalThis.CSSStyleSheet = class {
    replaceSync() {}
  };
  try {
    const doc = createFakeDocument();
    const mount = doc.createElement("div");
    const host = createUiHost(doc, { dockMount: mount });

    assert.equal(host.root.children.length, 0);
    assert.equal(host.dockRoot, mount.shadowRoot);
    const dock = mount.shadowRoot.children[0];
    assert.equal(dock.className, "dock");
    assert.ok(mount.shadowRoot.adoptedStyleSheets.length > 0);
    assert.ok(host.root.adoptedStyleSheets.length > 0);

    const button = host.addDockButton("Downloads", "↓");
    assert.equal(dock.children[0], button);
    assert.equal(button.getAttribute("aria-label"), "Downloads");
  } finally {
    globalThis.CSSStyleSheet = OriginalCSSStyleSheet;
  }
});

test("supports vertical dock direction, custom offset, SVG icons, and glyph buttons", () => {
  const OriginalCSSStyleSheet = globalThis.CSSStyleSheet;
  globalThis.CSSStyleSheet = class {
    replaceSync(text) {
      this.text = text;
    }
  };
  try {
    const doc = createFakeDocument();
    const host = createUiHost(doc, {
      dockDirection: "vertical",
      dockOffset: { right: 28, bottom: 96 },
    });

    assert.equal(host.root.host.dataset.dockDirection, "vertical");
    assert.equal(host.dockRoot, host.root);
    assert.equal(host.root.host.style.getPropertyValue("--dock-right"), "28px");
    assert.equal(
      host.root.host.style.getPropertyValue("--dock-bottom"),
      "96px"
    );
    const dock = host.root.children[0];
    assert.equal(dock.style.getPropertyValue("--dock-direction"), "column");

    const svgBtn = host.addDockButton(
      "Sort",
      '<svg viewBox="0 0 24 24"><path d="M0 0"/></svg>'
    );
    assert.equal(svgBtn.getAttribute("aria-label"), "Sort");
    assert.equal(
      svgBtn.querySelector("svg").getAttribute("aria-hidden"),
      "true"
    );

    const textBtn = host.addDockButton("Downloads", "↓");
    assert.equal(textBtn.textContent, "↓");
    assert.equal(textBtn.querySelector("svg"), null);
  } finally {
    globalThis.CSSStyleSheet = OriginalCSSStyleSheet;
  }
});

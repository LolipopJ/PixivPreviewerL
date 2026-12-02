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

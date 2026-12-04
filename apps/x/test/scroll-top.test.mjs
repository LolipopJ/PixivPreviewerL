import assert from "node:assert/strict";
import test from "node:test";

import { createBackToTop } from "../src/scroll-top.ts";

function fakeButton() {
  return {
    hidden: false,
    disabled: false,
    handlers: new Map(),
    attrs: new Map(),
    setAttribute(key, value) {
      this.attrs.set(key, String(value));
    },
    addEventListener(type, handler) {
      this.handlers.set(type, handler);
    },
  };
}

test("the back-to-top button stays visible and enables after scrolling", () => {
  const button = fakeButton();
  const host = { addDockButton: () => button };
  const i18n = {
    t: () => "Back to top",
    subscribe: () => () => {},
  };
  const page = new EventTarget();
  Object.assign(page, {
    scrollY: 0,
    scrolled: [],
    scrollTo(options) {
      this.scrolled.push(options);
    },
    matchMedia: () => ({ matches: false }),
  });

  createBackToTop(host, i18n, page);
  assert.equal(button.hidden, false);
  assert.equal(button.disabled, true);

  page.scrollY = 800;
  page.dispatchEvent(new Event("scroll"));
  assert.equal(button.hidden, false);
  assert.equal(button.disabled, false);

  button.handlers.get("click")();
  assert.deepEqual(page.scrolled, [{ top: 0, behavior: "smooth" }]);

  page.scrollY = 0;
  page.dispatchEvent(new Event("scroll"));
  assert.equal(button.hidden, false);
  assert.equal(button.disabled, true);
});

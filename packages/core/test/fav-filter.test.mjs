import assert from "node:assert/strict";
import test from "node:test";

import { createFavoriteFilter } from "../src/fav-filter/index.ts";

test("the button follows SPA routes and filters once per supported click", () => {
  const page = Object.assign(new EventTarget(), {
    location: { href: "https://x.com/home" },
  });
  page.history = {
    pushState(_state, _unused, path) {
      page.location.href = new URL(path, page.location.href).href;
    },
    replaceState(state, unused, path) {
      this.pushState(state, unused, path);
    },
  };
  const button = Object.assign(new EventTarget(), { setAttribute() {} });
  let calls = 0;
  createFavoriteFilter(
    { addDockButton: () => button },
    { t: (key) => key, subscribe() {} },
    {
      isSupportedPage: (url) => url.pathname === "/artist/media",
      hideFavoritedItems: () => calls++,
    },
    page
  );
  const click = () => button.dispatchEvent(new Event("click"));
  assert.equal(button.hidden, true);
  click();
  assert.equal(calls, 0);
  page.history.pushState({}, "", "/artist/media");
  assert.equal(button.hidden, false);
  click();
  click();
  assert.equal(calls, 2);
  page.history.replaceState({}, "", "/home");
  assert.equal(button.hidden, true);
  page.location.href = "https://x.com/artist/media";
  page.dispatchEvent(new Event("popstate"));
  assert.equal(button.hidden, false);
});

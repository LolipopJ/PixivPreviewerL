import assert from "node:assert/strict";
import test from "node:test";

import {
  formatFieldError,
  formatFieldLabel,
  readControlValue,
  renderSettingFieldRow,
  writeControlValue,
} from "../src/settings/controls.ts";
import {
  composeSettingsSchema,
  createSettingsStore,
  formatSettingInput,
} from "../src/settings/store.ts";

function setupGmEnv() {
  const storage = new Map();
  const changeListeners = new Map();
  Object.assign(globalThis, {
    GM_getValues: (keys) =>
      Object.fromEntries(keys.map((key) => [key, storage.get(key)])),
    GM_setValues: (values) => {
      const entries = Object.entries(values);
      for (const [key, value] of entries) storage.set(key, value);
      for (const [key, value] of entries) {
        for (const listen of changeListeners.get(key) ?? [])
          listen(key, undefined, value, true);
      }
    },
    GM_addValueChangeListener: (key, listen) => {
      const bucket = changeListeners.get(key) ?? [];
      bucket.push(listen);
      changeListeners.set(key, bucket);
    },
  });
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: { request: (_key, run) => Promise.resolve().then(run) },
  });
  return { storage };
}

test("draft changes stay isolated, validate and merge with another tab", async () => {
  setupGmEnv();
  const schema = composeSettingsSchema([
    { key: "delay", kind: "number", defaultValue: 300, min: 0 },
    { key: "enabled", kind: "boolean", defaultValue: true },
  ]);
  const a = createSettingsStore("test", schema);
  const b = createSettingsStore("test", schema);
  const sourcesA = [];
  a.subscribe((_next, _prev, source) => sourcesA.push(source));

  const draft = a.draft();
  draft.set("delay", 0);
  assert.equal(a.value.delay, 300);
  assert.equal(draft.dirty("delay"), true);
  assert.equal(draft.isDefault("delay"), false);

  const remote = b.draft();
  remote.set("enabled", false);
  await remote.save();
  assert.deepEqual(sourcesA, ["remote"]);
  assert.equal(draft.get("enabled"), false);
  assert.equal(draft.get("delay"), 0);
  assert.equal((await draft.save()).ok, true);
  assert.deepEqual(sourcesA, ["remote", "local"]);
  assert.deepEqual(b.value, { delay: 0, enabled: false });
  assert.equal(draft.dirty("delay"), false);

  draft.set("delay", -1);
  assert.deepEqual(await draft.save(), {
    ok: false,
    errors: { delay: "errNonNegative" },
  });
  assert.equal(a.value.delay, 0);
  draft.restore("delay");
  assert.equal(draft.get("delay"), 300);
  assert.equal(draft.isDefault("delay"), true);
  assert.equal(draft.dirty("delay"), true);
  draft.undo("delay");
  assert.equal(draft.get("delay"), 0);
  draft.restoreAll();
  assert.equal(draft.get("enabled"), true);
  assert.equal(a.value.enabled, false);
  assert.deepEqual(Object.keys(a.value), ["delay", "enabled"]);
});

test("supports text, integer, exclusiveMin, scale, allowNullUnlimited, and crossValidate", async () => {
  const { storage } = setupGmEnv();
  const schema = composeSettingsSchema(
    [
      {
        key: "tags",
        kind: "text",
        defaultValue: "",
        placeholder: "enter tags",
      },
      {
        key: "pageCount",
        kind: "number",
        defaultValue: 2,
        min: 1,
        integer: true,
      },
      {
        key: "holdMs",
        kind: "number",
        defaultValue: 300,
        exclusiveMin: 0,
      },
      {
        key: "timeoutMs",
        kind: "number",
        defaultValue: 30_000,
        exclusiveMin: 0,
        scale: 1000,
      },
      {
        key: "persistMs",
        kind: "number",
        defaultValue: 1_000,
        exclusiveMin: 0,
        scale: 1000,
      },
      {
        key: "maxAttempts",
        kind: "number",
        defaultValue: null,
        min: 1,
        integer: true,
        allowNullUnlimited: true,
      },
    ],
    (values) =>
      values.persistMs > values.timeoutMs ? { persistMs: "errExceeds" } : {},
    (raw) => raw.toLowerCase() === "不限"
  );

  const store = createSettingsStore("pixiv-test", schema);
  assert.equal(store.value.maxAttempts, null);
  assert.equal(formatSettingInput(schema.fields[3], 30_000), "30");
  assert.equal(formatSettingInput(schema.fields[5], null), "");

  const draft = store.draft();
  draft.set("tags", "ai, bad");
  draft.set("pageCount", "1.5");
  assert.deepEqual(await draft.save(), {
    ok: false,
    errors: { pageCount: "errInteger" },
  });

  draft.set("pageCount", "3");
  draft.set("holdMs", "0");
  assert.deepEqual(await draft.save(), {
    ok: false,
    errors: { holdMs: "errPositive" },
  });

  draft.set("holdMs", "250");
  draft.set("persistMs", "40");
  draft.set("timeoutMs", "30");
  assert.deepEqual(await draft.save(), {
    ok: false,
    errors: { persistMs: "errExceeds" },
  });

  draft.set("persistMs", "2");
  draft.set("timeoutMs", "10");
  draft.set("maxAttempts", "5");
  assert.equal((await draft.save()).ok, true);
  assert.deepEqual(store.value, {
    tags: "ai, bad",
    pageCount: 3,
    holdMs: 250,
    timeoutMs: 10_000,
    persistMs: 2_000,
    maxAttempts: 5,
  });

  draft.set("maxAttempts", "不限");
  assert.equal((await draft.save()).ok, true);
  assert.equal(store.value.maxAttempts, null);
  assert.equal(storage.get("pixiv-test.setting.maxAttempts"), null);

  draft.set("maxAttempts", "3");
  assert.equal((await draft.save()).ok, true);
  assert.equal(store.value.maxAttempts, 3);

  draft.set("maxAttempts", "");
  assert.equal((await draft.save()).ok, true);
  assert.equal(store.value.maxAttempts, null);

  draft.set("timeoutMs", "5");
  draft.restore("timeoutMs");
  assert.equal(draft.get("timeoutMs"), 30_000);
  assert.equal((await draft.save()).ok, true);
  assert.equal(store.value.timeoutMs, 30_000);
});

test("settings control helpers format errors and read/write field values", () => {
  const i18n = {
    t: (key) =>
      ({
        unlimited: "Unlimited",
        unitSec: "s",
        errRequired: "Required",
      })[key] ?? key,
    format: (key, value) => `${key}:${value}`,
  };

  const scaledNumberField = {
    key: "timeoutMs",
    kind: "number",
    defaultValue: 30_000,
    min: 1000,
    max: 60_000,
    scale: 1000,
    unit: "unitSec",
  };
  const unlimitedField = {
    key: "maxAttempts",
    kind: "number",
    defaultValue: null,
    min: 1,
    integer: true,
    allowNullUnlimited: true,
  };
  const booleanField = {
    key: "enabled",
    kind: "boolean",
    defaultValue: true,
  };
  const textField = {
    key: "tags",
    kind: "text",
    defaultValue: "",
  };

  assert.equal(
    formatFieldError(scaledNumberField, "errMin", i18n),
    "errMin:1 s"
  );
  assert.equal(
    formatFieldError(scaledNumberField, "errMax", i18n),
    "errMax:60 s"
  );
  assert.equal(formatFieldError(textField, "errRequired", i18n), "Required");

  const checkbox = { checked: false, value: "on" };
  writeControlValue(booleanField, checkbox, true);
  assert.equal(checkbox.checked, true);
  assert.equal(readControlValue(booleanField, checkbox, i18n), true);

  const numInput = { checked: false, value: "" };
  writeControlValue(scaledNumberField, numInput, 15_000);
  assert.equal(numInput.value, "15");
  assert.equal(readControlValue(scaledNumberField, numInput, i18n), "15");

  const unlimitedInput = { checked: false, value: "  unlimited  " };
  assert.equal(readControlValue(unlimitedField, unlimitedInput, i18n), null);
  writeControlValue(unlimitedField, unlimitedInput, null);
  assert.equal(unlimitedInput.value, "");
});

test("formatFieldLabel resolves platform-specific labelArgs without duplicating i18n keys", () => {
  const i18n = {
    t: (key) =>
      ({ favorite: "点赞", favoriteColorTier1: "%1徽章 1 档阈值（≤）" })[key] ??
      key,
    format: (key, ...vals) => {
      const msg = { favoriteColorTier1: "%1徽章 1 档阈值（≤）" }[key] ?? key;
      return msg.replace(/%(\d+)/g, (_, i) =>
        String(vals[Number(i) - 1] ?? "")
      );
    },
  };
  assert.equal(
    formatFieldLabel(
      { key: "favoriteColorTier1", labelArgs: ["favorite"] },
      i18n
    ),
    "点赞徽章 1 档阈值（≤）"
  );
  assert.equal(formatFieldLabel({ key: "hoverDelay" }, i18n), "hoverDelay");
});

test("color-tiers field validates custom tiers, order, hex colors, and tracks dirty/default", async () => {
  setupGmEnv();
  const defaults = {
    tiers: [
      { max: 100, color: "#475569" },
      { max: 500, color: "#15803d" },
    ],
    overflowColor: "#9f1239",
  };
  const schema = composeSettingsSchema([
    { key: "colors", kind: "color-tiers", defaultValue: defaults },
  ]);
  const store = createSettingsStore("tiers", schema);
  const draft = store.draft();
  assert.equal(draft.isDefault("colors"), true);
  assert.equal(draft.dirty("colors"), false);

  // Out-of-order thresholds rejected
  draft.set("colors", {
    tiers: [
      { max: "500", color: "#475569" },
      { max: "500", color: "#15803d" },
    ],
    overflowColor: "#9f1239",
  });
  let res = await draft.save();
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.errors.colors, "errThresholdOrder");

  // Invalid hex color rejected
  draft.set("colors", {
    tiers: [{ max: 100, color: "red" }],
    overflowColor: "#9f1239",
  });
  res = await draft.save();
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.errors.colors, "errColor");

  // Adding a tier and customizing overflowColor succeeds
  draft.set("colors", {
    tiers: [
      { max: "100", color: "#112233" },
      { max: "500", color: "#445566" },
      { max: "1000", color: "#778899" },
    ],
    overflowColor: "#AABBCC",
  });
  assert.equal(draft.dirty("colors"), true);
  res = await draft.save();
  assert.equal(res.ok, true);
  assert.deepEqual(store.value.colors, {
    tiers: [
      { max: 100, color: "#112233" },
      { max: 500, color: "#445566" },
      { max: 1000, color: "#778899" },
    ],
    overflowColor: "#aabbcc",
  });

  // Removing all tiers is valid
  draft.set("colors", { tiers: [], overflowColor: "#000000" });
  res = await draft.save();
  assert.equal(res.ok, true);
  assert.deepEqual(store.value.colors, { tiers: [], overflowColor: "#000000" });

  // Restoring defaults resets back to defaults
  draft.restore("colors");
  assert.equal(draft.isDefault("colors"), true);
  assert.equal((await draft.save()).ok, true);
  assert.deepEqual(store.value.colors, defaults);
});

test("color-tiers editor cancels pending rAF color emit on write and immediate edits", () => {
  const frames = new Map();
  let nextFrame = 1;
  const cancelled = [];
  const fakeWindow = {
    requestAnimationFrame(cb) {
      const id = nextFrame++;
      frames.set(id, cb);
      return id;
    },
    cancelAnimationFrame(id) {
      cancelled.push(id);
      frames.delete(id);
    },
  };

  const makeEl = (tag) => {
    const listeners = new Map();
    const el = {
      tagName: tag.toUpperCase(),
      type: "",
      className: "",
      classList: {
        add() {},
        remove() {},
        toggle() {},
      },
      value: "",
      textContent: "",
      hidden: false,
      disabled: false,
      dataset: {},
      children: [],
      attrs: new Map(),
      setAttribute(k, v) {
        this.attrs.set(k, String(v));
      },
      removeAttribute(k) {
        this.attrs.delete(k);
      },
      append(...nodes) {
        this.children.push(...nodes);
      },
      prepend(...nodes) {
        this.children.unshift(...nodes);
      },
      replaceChildren(...nodes) {
        this.children = [...nodes];
      },
      remove() {},
      focus() {},
      addEventListener(type, fn) {
        const list = listeners.get(type) ?? [];
        list.push(fn);
        listeners.set(type, list);
      },
      dispatch(type) {
        for (const fn of listeners.get(type) ?? []) fn();
      },
      querySelectorAll(cls) {
        const result = [];
        const walk = (node) => {
          if (node.className === cls) result.push(node);
          for (const child of node.children ?? []) walk(child);
        };
        walk(this);
        return result;
      },
      querySelector(sel) {
        const cls = sel.startsWith(".") ? sel.slice(1) : sel;
        return this.querySelectorAll(cls)[0] ?? null;
      },
    };
    return el;
  };

  const doc = {
    defaultView: fakeWindow,
    createElement: makeEl,
  };

  const commits = [];
  const session = {
    get: () => ({
      tiers: [{ max: 100, color: "#111111" }],
      overflowColor: "#222222",
    }),
    set(_key, value) {
      commits.push(value);
    },
    dirty: () => false,
    isDefault: () => true,
    undo() {},
    restore() {},
  };

  const { entry, syncInput } = renderSettingFieldRow({
    doc,
    root: { activeElement: null },
    field: {
      key: "colors",
      kind: "color-tiers",
      defaultValue: {
        tiers: [{ max: 100, color: "#111111" }],
        overflowColor: "#222222",
      },
    },
    i18n: { t: (k) => k },
    translate() {},
    registerTranslation() {},
    getSession: () => session,
    onClearStatus() {},
    onSyncAdvancedState() {},
  });

  syncInput();

  const colorInput = entry.input.querySelector(".pp-color-input");
  // First drag fires leading emit and schedules rAF; second drag queues trailing emit
  colorInput.value = "#333333";
  colorInput.dispatch("input");
  colorInput.value = "#444444";
  colorInput.dispatch("input");
  assert.equal(commits.length, 1);
  assert.equal(frames.size, 1);

  // External write() must cancel the pending trailing rAF so no stale commit fires
  syncInput();
  assert.equal(frames.size, 0);
  assert.equal(cancelled.length, 1);

  // Trigger another pending trailing rAF, then perform an immediate threshold edit
  const colorInput2 = entry.input.querySelector(".pp-color-input");
  const maxInput = entry.input.querySelector(".pp-color-tier-max");
  colorInput2.value = "#555555";
  colorInput2.dispatch("input");
  colorInput2.value = "#666666";
  colorInput2.dispatch("input");
  assert.equal(commits.length, 2);
  assert.equal(frames.size, 1);

  maxInput.value = "250";
  maxInput.dispatch("input");
  assert.equal(commits.length, 3);
  assert.equal(frames.size, 0);
  assert.equal(cancelled.length, 2);
});

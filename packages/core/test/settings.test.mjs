import assert from "node:assert/strict";
import test from "node:test";

import {
  composeSettingsSchema,
  createSettingsStore,
} from "../src/settings/store.ts";

test("draft changes stay isolated, validate and merge with another tab", async () => {
  const storage = new Map();
  const changeListeners = new Map();
  Object.assign(globalThis, {
    GM_getValues: (keys) =>
      Object.fromEntries(keys.map((key) => [key, storage.get(key)])),
    GM_setValues: (values) => {
      for (const [key, value] of Object.entries(values))
        storage.set(key, value);
    },
    GM_setValue: (key, value) => {
      storage.set(key, value);
      for (const listen of changeListeners.get(key) ?? [])
        listen(key, undefined, value, true);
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
  const schema = composeSettingsSchema([
    { key: "delay", kind: "number", defaultValue: 300, min: 0 },
    { key: "enabled", kind: "boolean", defaultValue: true },
  ]);
  const a = createSettingsStore("test", schema);
  const b = createSettingsStore("test", schema);
  const draft = a.draft();
  draft.set("delay", 0);
  assert.equal(a.value.delay, 300);
  const remote = b.draft();
  remote.set("enabled", false);
  await remote.save();
  assert.equal(draft.get("enabled"), false);
  assert.equal(draft.get("delay"), 0);
  assert.equal((await draft.save()).ok, true);
  assert.deepEqual(b.value, { delay: 0, enabled: false });

  draft.set("delay", -1);
  assert.deepEqual(await draft.save(), {
    ok: false,
    errors: { delay: "invalid" },
  });
  assert.equal(a.value.delay, 0);
  draft.restore("delay");
  assert.equal(draft.get("delay"), 300);
  draft.undo("delay");
  assert.equal(draft.get("delay"), 0);
  draft.restoreAll();
  assert.equal(draft.get("enabled"), true);
  assert.equal(a.value.enabled, false);
  assert.deepEqual(Object.keys(a.value), ["delay", "enabled"]);
});

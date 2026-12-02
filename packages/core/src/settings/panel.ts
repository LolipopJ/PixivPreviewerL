import type { UiHost } from "@previewer/core/host";
import type { I18n } from "@previewer/core/i18n";
import { addShadowStyle } from "@previewer/core/infra/dom";
import { createLogger } from "@previewer/core/infra/logger";

import type { SettingField, SettingsStore } from "./store";

const css = `
  .settings-panel fieldset { padding: 0; border: 0; margin: 0; min-width: 0; }
  .settings-panel section { display: grid; gap: 6px; margin-block: 12px; }
  .settings-panel h3 { margin: 0; font-size: 1rem; }
  .settings-panel details { margin-block: 12px; }
  .settings-panel summary { cursor: pointer; }
  .setting-field { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 8px; align-items: center; }
  .setting-actions { grid-column: 1 / -1; display: flex; gap: 4px; flex-wrap: wrap; }
  .setting-actions button { font-size: .8rem; }
  .setting-field input[type="number"] { width: 6.5em; }
  .setting-field input[aria-invalid="true"] { outline: 1px solid var(--ui-danger); }
  .setting-error { grid-column: 1 / -1; color: var(--ui-danger); }
`;

export function mountSettingsPanel<Fields extends readonly SettingField[]>(
  host: UiHost,
  store: SettingsStore<Fields>,
  i18n: I18n
) {
  addShadowStyle(host.root, css);
  const doc = host.root.ownerDocument;
  const form = doc.createElement("form");
  form.className = "panel settings-panel";
  form.hidden = true;
  form.noValidate = true;
  form.tabIndex = -1;
  form.setAttribute("role", "dialog");
  const title = doc.createElement("h2");
  title.id = "previewer-settings-title";
  form.setAttribute("aria-labelledby", title.id);
  const header = doc.createElement("header");
  const fields = doc.createElement("fieldset");
  const footer = doc.createElement("footer");
  const message = doc.createElement("p");
  message.className = "setting-error";
  message.setAttribute("role", "alert");
  const translations: Array<() => void> = [];
  const controls = new Map<
    string,
    { input: HTMLInputElement | HTMLSelectElement; error: HTMLElement }
  >();
  let session: ReturnType<typeof store.draft> | undefined;
  let opener: HTMLElement | null = null;

  function translate(node: HTMLElement, key: string) {
    translations.push(() => {
      node.textContent = i18n.t(key);
    });
  }

  function button(key: string, action?: () => void) {
    const node = doc.createElement("button");
    node.type = action ? "button" : "submit";
    translate(node, key);
    if (action) node.addEventListener("click", action);
    return node;
  }

  function close() {
    form.hidden = true;
    session = undefined;
    opener?.focus();
    opener = null;
  }

  translate(title, "settings");
  header.append(title, button("close", close));
  const advanced = store.fields.some((field) => field.section === "advanced")
    ? doc.createElement("details")
    : undefined;
  if (advanced) {
    const summary = doc.createElement("summary");
    translate(summary, "advanced");
    advanced.append(summary);
  }
  const sections = new Map<string, HTMLElement>();
  const updateFields: Array<() => void> = [];

  for (const field of store.fields) {
    const parent = field.section === "advanced" ? advanced! : fields;
    const group = field.group ?? "general";
    const sectionKey = (field.section ?? "common") + ":" + group;
    let section = sections.get(sectionKey);
    if (!section) {
      section = doc.createElement("section");
      const heading = doc.createElement("h3");
      translate(heading, group);
      section.append(heading);
      parent.append(section);
      sections.set(sectionKey, section);
    }

    const row = doc.createElement("div");
    row.className = "setting-field";
    const label = doc.createElement("label");
    translate(label, field.label ?? field.key);
    const input = doc.createElement(
      field.kind === "select" ? "select" : "input"
    );
    input.id = "previewer-setting-" + field.key;
    label.htmlFor = input.id;

    if (field.kind === "select" && input instanceof HTMLSelectElement) {
      for (const choice of field.options) {
        const option = doc.createElement("option");
        option.value = choice.value;
        translate(option, choice.label);
        input.append(option);
      }
    } else if (input instanceof HTMLInputElement) {
      input.type = field.kind === "boolean" ? "checkbox" : "number";
      if (field.kind === "number") {
        input.step = "any";
        if (field.min !== undefined) input.min = String(field.min);
        if (field.max !== undefined) input.max = String(field.max);
      }
    }

    const control = doc.createElement("div");
    control.append(input);
    if (field.kind === "number" && field.unit) control.append(" " + field.unit);
    const error = doc.createElement("span");
    error.id = input.id + "-error";
    error.className = "setting-error";
    error.hidden = true;
    input.setAttribute("aria-describedby", error.id);
    const actions = doc.createElement("div");
    actions.className = "setting-actions";

    function clearError() {
      error.hidden = true;
      input.removeAttribute("aria-invalid");
    }

    function syncInput() {
      if (!session) return;
      const value = session.get(field.key);
      if (input instanceof HTMLInputElement && input.type === "checkbox") {
        input.checked = value === true;
      } else {
        input.value = String(value ?? "");
      }
      undo.disabled = !session.dirty(field.key);
    }

    const restore = button("restore", () => {
      session?.restore(field.key);
      clearError();
      syncInput();
    });
    const undo = button("undo", () => {
      session?.undo(field.key);
      clearError();
      syncInput();
    });
    actions.append(restore, undo);
    input.addEventListener("input", () => {
      const value =
        input instanceof HTMLInputElement && input.type === "checkbox"
          ? input.checked
          : input.value;
      session?.set(field.key, value);
      undo.disabled = !session?.dirty(field.key);
      clearError();
    });
    row.append(label, control, error, actions);
    section.append(row);
    controls.set(field.key, { input, error });
    updateFields.push(syncInput);
  }

  if (advanced) fields.append(advanced);
  const clearErrors = () => {
    message.textContent = "";
    for (const { input, error } of controls.values()) {
      input.removeAttribute("aria-invalid");
      error.hidden = true;
    }
  };
  const reset = button("restoreAll", () => {
    session?.restoreAll();
    clearErrors();
    updateFields.forEach((update) => update());
  });
  const save = button("save");
  footer.append(reset, save);
  form.append(header, fields, message, footer);
  host.root.append(form);

  form.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    close();
  });
  const log = createLogger("Previewer settings");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const draft = session;
    if (!draft || save.disabled) return;
    clearErrors();
    fields.disabled = true;
    reset.disabled = save.disabled = true;
    try {
      const result = await draft.save();
      if (session !== draft) return;
      if (result.ok) {
        close();
        return;
      }

      let firstError: HTMLElement | undefined;
      for (const [key, label] of Object.entries(result.errors)) {
        const control = controls.get(key);
        if (!control) continue;
        control.error.textContent = i18n.t(label);
        control.error.hidden = false;
        control.input.setAttribute("aria-invalid", "true");
        firstError ??= control.input;
      }
      const errorSection = firstError?.closest("details");
      if (errorSection) errorSection.open = true;
      fields.disabled = false;
      firstError?.focus();
    } catch (error) {
      if (session === draft) message.textContent = i18n.t("saveFailed");
      log("warn", i18n.t("saveFailed"), error);
    } finally {
      fields.disabled = reset.disabled = save.disabled = false;
    }
  });

  function translateAll() {
    translations.forEach((update) => update());
  }
  translateAll();
  i18n.subscribe(translateAll);
  store.subscribe(() => updateFields.forEach((update) => update()));

  return () => {
    if (!session) {
      const focused = doc.activeElement;
      opener =
        focused instanceof HTMLElement && focused !== host.root.host
          ? focused
          : null;
      session = store.draft();
      if (advanced) advanced.open = false;
      clearErrors();
      updateFields.forEach((update) => update());
      form.hidden = false;
    }
    form.focus();
  };
}

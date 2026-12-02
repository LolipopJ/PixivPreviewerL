import type { UiHost } from "@previewer/core/host";
import { restoreDefaultIcon, undoIcon } from "@previewer/core/host/icons";
import type { I18n } from "@previewer/core/i18n";
import { addShadowStyle } from "@previewer/core/infra/dom";
import { createLogger } from "@previewer/core/infra/logger";

import type { SettingField, SettingsStore } from "#settings-store";
import { formatSettingInput } from "#settings-store";

const css = `
  #pp-settings-panel {
    --pp-settings-bg: #fff;
    --pp-settings-fg: #222;
    --pp-settings-muted: #666;
    --pp-settings-border: #ddd;
    --pp-settings-surface: #f7f9fb;
    --pp-settings-action: #006eb8;
    --pp-settings-action-fg: #fff;
    --pp-settings-accent-bg: rgba(0, 110, 184, .08);
    --pp-settings-accent-border: rgba(0, 110, 184, .38);
    --pp-settings-danger: #c62828;
    --pp-settings-danger-bg: rgba(198, 40, 40, .08);
    --pp-settings-success: #1b5e20;
    --pp-settings-success-bg: rgba(27, 94, 32, .08);
    position: fixed;
    right: 20px;
    bottom: 20px;
    z-index: 100001;
    pointer-events: auto;
    display: flex;
    flex-direction: column;
    width: min(460px, calc(100vw - 24px));
    max-height: min(680px, calc(100vh - 24px));
    box-sizing: border-box;
    border: 1px solid var(--pp-settings-border);
    border-radius: 12px;
    background: var(--pp-settings-bg);
    color: var(--pp-settings-fg);
    box-shadow: 0 12px 36px rgba(0, 0, 0, .24);
    font: 13px/1.45 sans-serif;
  }
  #pp-settings-panel *, #pp-settings-panel *::before, #pp-settings-panel *::after {
    box-sizing: border-box;
  }
  #pp-settings-panel [hidden] {
    display: none;
  }
  #pp-settings-panel header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--pp-settings-border);
    flex-shrink: 0;
  }
  #pp-settings-panel h2 {
    margin: 0;
    font-size: 16px;
    color: inherit;
  }
  #pp-settings-panel .pp-settings-body {
    flex: 1;
    min-height: 0;
    min-width: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 12px 16px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  #pp-settings-panel .pp-settings-group {
    border: 1px solid var(--pp-settings-border);
    border-radius: 8px;
    padding: 10px 12px;
    background: var(--pp-settings-surface);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  #pp-settings-panel .pp-settings-group h3 {
    margin: 0;
    font-size: 14px;
    color: inherit;
  }
  #pp-settings-panel .pp-settings-advanced-toggle {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    font-weight: 600;
    background: var(--pp-settings-surface);
  }
  #pp-settings-panel .pp-settings-advanced-toggle[data-modified="true"] {
    color: var(--pp-settings-action);
    border-color: var(--pp-settings-accent-border);
    background: var(--pp-settings-accent-bg);
  }
  #pp-settings-panel .pp-settings-advanced-body {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  #pp-settings-panel .pp-settings-advanced-body[hidden] {
    display: none;
  }
  #pp-settings-panel .pp-settings-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px;
    border-radius: 6px;
    border-top: 1px solid var(--pp-settings-border);
  }
  #pp-settings-panel .pp-settings-field:first-of-type {
    border-top: 0;
  }
  #pp-settings-panel .pp-settings-field[data-modified="true"] {
    background: var(--pp-settings-accent-bg);
    box-shadow: inset 3px 0 0 var(--pp-settings-action);
  }
  #pp-settings-panel .pp-settings-field[data-modified="true"] .pp-settings-label {
    color: var(--pp-settings-action);
  }
  #pp-settings-panel .pp-settings-field[data-modified="true"] input[type="text"]:not([aria-invalid="true"]),
  #pp-settings-panel .pp-settings-field[data-modified="true"] select:not([aria-invalid="true"]) {
    border-color: var(--pp-settings-action);
  }
  #pp-settings-panel .pp-settings-field[data-modified="true"] input[type="checkbox"] {
    accent-color: var(--pp-settings-action);
  }
  #pp-settings-panel .pp-settings-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  #pp-settings-panel .pp-settings-label {
    font-weight: 600;
    flex: 1;
    min-width: 0;
    cursor: pointer;
  }
  #pp-settings-panel .pp-settings-control {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }
  #pp-settings-panel .pp-settings-field[data-control="text"] .pp-settings-row {
    flex-wrap: wrap;
  }
  #pp-settings-panel .pp-settings-field[data-control="text"] .pp-settings-control {
    width: 100%;
  }
  #pp-settings-panel input[type="text"],
  #pp-settings-panel select {
    padding: 4px 8px;
    border: 1px solid var(--pp-settings-border);
    border-radius: 6px;
    background: var(--pp-settings-bg);
    color: var(--pp-settings-fg);
    font: inherit;
  }
  #pp-settings-panel .pp-settings-field[data-control="number"] input[type="text"] {
    width: 96px;
    text-align: right;
  }
  #pp-settings-panel .pp-settings-field[data-control="text"] input[type="text"] {
    flex: 1;
    min-width: 0;
  }
  #pp-settings-panel input[aria-invalid="true"],
  #pp-settings-panel select[aria-invalid="true"] {
    border-color: var(--pp-settings-danger);
  }
  #pp-settings-panel .pp-settings-unit {
    color: var(--pp-settings-muted);
    font-size: 12px;
    white-space: nowrap;
  }
  #pp-settings-panel .pp-settings-desc {
    color: var(--pp-settings-muted);
    font-size: 12px;
  }
  #pp-settings-panel .pp-settings-error {
    color: var(--pp-settings-danger);
    font-size: 12px;
  }
  #pp-settings-panel button {
    border: 1px solid var(--pp-settings-border);
    border-radius: 6px;
    padding: 4px 8px;
    background: var(--pp-settings-bg);
    color: var(--pp-settings-fg);
    cursor: pointer;
    font: inherit;
    white-space: nowrap;
  }
  #pp-settings-panel button:hover {
    border-color: var(--pp-settings-action);
  }
  #pp-settings-panel button.pp-settings-icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 24px;
    height: 24px;
    padding: 4px;
    color: var(--pp-settings-muted);
  }
  #pp-settings-panel button.pp-settings-icon-btn[hidden] {
    display: none;
  }
  #pp-settings-panel button.pp-settings-icon-btn svg {
    display: block;
    width: 14px;
    height: 14px;
  }
  #pp-settings-panel button.pp-settings-revert-one {
    color: var(--pp-settings-action);
    border-color: var(--pp-settings-accent-border);
  }
  #pp-settings-panel button.pp-settings-primary {
    border-color: var(--pp-settings-action);
    background: var(--pp-settings-action);
    color: var(--pp-settings-action-fg);
    font-weight: 600;
    padding: 6px 14px;
  }
  #pp-settings-panel button:focus-visible,
  #pp-settings-panel input:focus-visible,
  #pp-settings-panel select:focus-visible {
    outline: 2px solid var(--pp-settings-action);
    outline-offset: 2px;
  }
  #pp-settings-panel footer {
    border-top: 1px solid var(--pp-settings-border);
    padding: 10px 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    flex-shrink: 0;
  }
  #pp-settings-panel .pp-settings-status {
    padding: 6px 8px;
    border-radius: 6px;
    font-size: 12px;
  }
  #pp-settings-panel .pp-settings-status[data-state="success"] {
    color: var(--pp-settings-success);
    background: var(--pp-settings-success-bg);
  }
  #pp-settings-panel .pp-settings-status[data-state="error"] {
    color: var(--pp-settings-danger);
    background: var(--pp-settings-danger-bg);
  }
  #pp-settings-panel .pp-settings-actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
  }
  #pp-settings-panel .pp-settings-actions .pp-settings-restore-all {
    margin-right: auto;
  }
  @media (prefers-color-scheme: dark) {
    #pp-settings-panel {
      --pp-settings-bg: #222;
      --pp-settings-fg: #eee;
      --pp-settings-muted: #bbb;
      --pp-settings-border: #444;
      --pp-settings-surface: #2a2a2a;
      --pp-settings-action: #4ea8de;
      --pp-settings-action-fg: #111;
      --pp-settings-accent-bg: rgba(78, 168, 222, .14);
      --pp-settings-accent-border: rgba(78, 168, 222, .5);
      --pp-settings-danger: #ff7b7b;
      --pp-settings-danger-bg: rgba(255, 123, 123, .14);
      --pp-settings-success: #7ee787;
      --pp-settings-success-bg: rgba(126, 231, 135, .14);
    }
  }
`;

export function mountSettingsPanel<Fields extends readonly SettingField[]>(
  host: UiHost,
  store: SettingsStore<Fields>,
  i18n: I18n
) {
  addShadowStyle(host.root, css);
  const doc = host.root.ownerDocument;
  const form = doc.createElement("form");
  form.id = "pp-settings-panel";
  form.hidden = true;
  form.noValidate = true;
  form.tabIndex = -1;
  form.setAttribute("role", "dialog");
  form.setAttribute("aria-modal", "false");
  const title = doc.createElement("h2");
  title.id = "pp-settings-heading";
  form.setAttribute("aria-labelledby", title.id);
  const header = doc.createElement("header");
  const fields = doc.createElement("div");
  fields.className = "pp-settings-body";
  // Chromium never turns a <fieldset> into a scroll container, so the body is a plain div
  // and its disabled state during save is expressed with `inert`.
  fields.setAttribute("role", "group");
  const footer = doc.createElement("footer");
  const footerActions = doc.createElement("div");
  footerActions.className = "pp-settings-actions";
  const message = doc.createElement("div");
  message.className = "pp-settings-status";
  message.setAttribute("role", "status");
  message.setAttribute("aria-live", "polite");
  message.hidden = true;
  const translations: Array<() => void> = [];
  const controls = new Map<
    string,
    {
      field: SettingField;
      input: HTMLInputElement | HTMLSelectElement;
      error: HTMLElement;
      syncInput: () => void;
      refreshError: () => void;
      errorCode?: string;
    }
  >();
  const rowUpdaters: Array<() => void> = [];
  let session: ReturnType<typeof store.draft> | undefined;
  let opener: HTMLElement | null = null;
  let statusText: (() => string) | undefined;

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

  function clearStatus() {
    statusText = undefined;
    message.hidden = true;
    message.removeAttribute("data-state");
    message.textContent = "";
  }

  function showStatus(state: "success" | "error", text: () => string) {
    statusText = text;
    message.dataset.state = state;
    message.textContent = text();
    message.hidden = false;
  }

  function formatFieldError(field: SettingField, code: string) {
    if (field.kind === "number" && (code === "errMin" || code === "errMax")) {
      const bound =
        code === "errMin" ? (field.min ?? field.exclusiveMin) : field.max;
      if (bound !== undefined) {
        const displayBound = field.scale
          ? Number((bound / field.scale).toPrecision(12))
          : bound;
        const formatted = field.unit
          ? `${displayBound} ${i18n.t(field.unit)}`
          : displayBound;
        return i18n.format(code, formatted);
      }
    }
    return i18n.t(code);
  }

  function close() {
    if (
      session &&
      store.fields.some(({ key }) => session!.dirty(key)) &&
      !doc.defaultView!.confirm(i18n.t("confirmDiscard"))
    )
      return;
    form.hidden = true;
    session = undefined;
    clearStatus();
    if (opener?.isConnected && opener !== doc.body)
      opener.focus({ preventScroll: true });
    opener = null;
  }

  translate(title, "settings");
  const closeButton = button("close", close);
  header.append(title, closeButton);
  const advancedBody = doc.createElement("div");
  advancedBody.id = "pp-settings-advanced-body";
  advancedBody.className = "pp-settings-advanced-body";
  const advancedToggle = doc.createElement("button");
  advancedToggle.type = "button";
  advancedToggle.addEventListener("click", () =>
    expandAdvanced(advancedBody.hidden === true)
  );
  advancedToggle.className = "pp-settings-advanced-toggle";
  advancedToggle.setAttribute("aria-controls", advancedBody.id);
  const advancedLabel = doc.createElement("span");
  translate(advancedLabel, "advanced");
  const advancedArrow = doc.createElement("span");
  advancedArrow.setAttribute("aria-hidden", "true");
  advancedToggle.replaceChildren(advancedLabel, advancedArrow);

  function expandAdvanced(expanded: boolean) {
    advancedBody.hidden = !expanded;
    advancedToggle.setAttribute("aria-expanded", String(expanded));
    advancedArrow.textContent = expanded ? "▾" : "▸";
  }

  function syncAdvancedState() {
    if (!session) return;
    const anyDirty = store.fields.some(
      (field) => field.section === "advanced" && session!.dirty(field.key)
    );
    if (anyDirty) advancedToggle.dataset.modified = "true";
    else advancedToggle.removeAttribute("data-modified");
  }

  const sections = new Map<string, HTMLElement>();
  const updateFields: Array<() => void> = [];

  for (const field of store.fields) {
    const parent = field.section === "advanced" ? advancedBody : fields;
    const group = field.group ?? "general";
    const sectionKey = (field.section ?? "common") + ":" + group;
    let section = sections.get(sectionKey);
    if (!section) {
      section = doc.createElement("section");
      section.className = "pp-settings-group";
      section.dataset.settingGroup = group;
      const heading = doc.createElement("h3");
      translate(heading, group);
      section.append(heading);
      parent.append(section);
      sections.set(sectionKey, section);
    }

    const row = doc.createElement("div");
    row.className = "pp-settings-field";
    row.dataset.control = field.kind;
    row.dataset.settingKey = field.key;
    const mainRow = doc.createElement("div");
    mainRow.className = "pp-settings-row";
    const label = doc.createElement("label");
    label.className = "pp-settings-label";
    const labelKey = field.label ?? field.key;
    translate(label, labelKey);
    const input = doc.createElement(
      field.kind === "select" ? "select" : "input"
    );
    input.id = "pp-setting-" + field.key;
    label.htmlFor = input.id;

    if (field.kind === "select" && input instanceof HTMLSelectElement) {
      for (const choice of field.options) {
        const option = doc.createElement("option");
        option.value = choice.value;
        translate(option, choice.label);
        input.append(option);
      }
    } else if (input instanceof HTMLInputElement && field.kind !== "select") {
      if (field.kind === "boolean") {
        input.type = "checkbox";
      } else if (field.kind === "text") {
        input.type = "text";
        if (field.placeholder) {
          const placeholderKey = field.placeholder;
          translations.push(() => {
            input.placeholder = i18n.t(placeholderKey);
          });
        }
      } else {
        input.type = "text";
        input.inputMode = field.integer ? "numeric" : "decimal";
        if (field.placeholder) {
          const placeholderKey = field.placeholder;
          translations.push(() => {
            input.placeholder = i18n.t(placeholderKey);
          });
        }
      }
    }

    const control = doc.createElement("div");
    control.className = "pp-settings-control";
    control.append(input);
    if (field.kind === "number" && field.unit) {
      const unitEl = doc.createElement("span");
      unitEl.className = "pp-settings-unit";
      translate(unitEl, field.unit);
      control.append(unitEl);
    }

    let descEl: HTMLElement | undefined;
    if (field.description) {
      descEl = doc.createElement("div");
      descEl.id = input.id + "-desc";
      descEl.className = "pp-settings-desc";
      translate(descEl, field.description);
    }

    const error = doc.createElement("div");
    error.id = input.id + "-error";
    error.className = "pp-settings-error";
    error.hidden = true;
    const baseDescribedBy = descEl?.id;
    if (baseDescribedBy)
      input.setAttribute("aria-describedby", baseDescribedBy);

    const entry = {
      field,
      input,
      error,
      errorCode: undefined as string | undefined,
      syncInput,
      refreshError() {
        if (!entry.errorCode) return;
        error.textContent = formatFieldError(field, entry.errorCode);
      },
    };

    function clearError() {
      entry.errorCode = undefined;
      error.hidden = true;
      error.textContent = "";
      input.removeAttribute("aria-invalid");
      if (baseDescribedBy)
        input.setAttribute("aria-describedby", baseDescribedBy);
      else input.removeAttribute("aria-describedby");
    }

    function syncRowState() {
      if (!session) return;
      const dirty = session.dirty(field.key);
      const isDefault = session.isDefault(field.key);
      if (dirty) row.dataset.modified = "true";
      else row.removeAttribute("data-modified");
      restore.hidden = isDefault;
      undo.hidden = !dirty;
      undo.disabled = !dirty;
      syncAdvancedState();
    }

    function syncInput() {
      if (!session) return;
      const value = session.get(field.key);
      if (input instanceof HTMLInputElement && input.type === "checkbox") {
        input.checked = value === true;
      } else {
        input.value = String(formatSettingInput(field, value));
      }
      syncRowState();
    }

    function iconButton(
      key: string,
      label: string,
      icon: string,
      action: () => void
    ) {
      const node = doc.createElement("button");
      node.type = "button";
      node.className = "pp-settings-icon-btn";
      node.innerHTML = icon;
      translations.push(() => {
        node.title = i18n.t(key);
        node.setAttribute("aria-label", i18n.format(label, i18n.t(labelKey)));
      });
      node.addEventListener("click", action);
      return node;
    }

    const restore = iconButton(
      "restore",
      "restoreField",
      restoreDefaultIcon,
      () => {
        const wasFocused = host.root.activeElement === restore;
        session?.restore(field.key);
        clearError();
        clearStatus();
        syncInput();
        if (wasFocused && restore.hidden) input.focus();
      }
    );
    const undo = iconButton("undo", "undoField", undoIcon, () => {
      const wasFocused = host.root.activeElement === undo;
      session?.undo(field.key);
      clearError();
      clearStatus();
      syncInput();
      if (wasFocused && undo.hidden) input.focus();
    });
    undo.classList.add("pp-settings-revert-one");
    control.prepend(restore, undo);

    const onChange = () => {
      let value: unknown;
      if (input instanceof HTMLInputElement && input.type === "checkbox") {
        value = input.checked;
      } else if (field.kind === "number" && field.allowNullUnlimited) {
        const trimmed = input.value.trim();
        value =
          trimmed.toLowerCase() === i18n.t("unlimited").toLowerCase()
            ? null
            : input.value;
      } else {
        value = input.value;
      }
      session?.set(field.key, value);
      clearError();
      clearStatus();
      syncRowState();
    };
    input.addEventListener("input", onChange);
    if (field.kind === "select" || field.kind === "boolean") {
      input.addEventListener("change", onChange);
    }

    mainRow.append(label, control);
    row.append(mainRow);
    if (descEl) row.append(descEl);
    row.append(error);
    section.append(row);
    controls.set(field.key, entry);
    updateFields.push(syncInput);
    rowUpdaters.push(() => {
      const active = host.root.activeElement === input;
      if (!active || !session?.dirty(field.key)) {
        syncInput();
      } else {
        syncRowState();
      }
    });
  }

  if (advancedBody.childElementCount)
    fields.append(advancedToggle, advancedBody);
  const clearErrors = () => {
    clearStatus();
    for (const entry of controls.values()) {
      entry.errorCode = undefined;
      entry.input.removeAttribute("aria-invalid");
      entry.error.hidden = true;
      entry.error.textContent = "";
      if (entry.field.description) {
        entry.input.setAttribute("aria-describedby", entry.input.id + "-desc");
      } else {
        entry.input.removeAttribute("aria-describedby");
      }
    }
  };
  const reset = button("restoreAll", () => {
    session?.restoreAll();
    clearErrors();
    updateFields.forEach((update) => update());
  });
  reset.className = "pp-settings-restore-all";
  const save = button("save");
  save.className = "pp-settings-primary";
  footerActions.append(reset, save);
  footer.append(message, footerActions);
  form.append(header, fields, footer);
  host.root.append(form);

  form.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    close();
  });
  const log = createLogger("Previewer settings");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const draft = session;
    if (!draft || save.disabled) return;
    clearErrors();
    fields.inert = true;
    reset.disabled = save.disabled = true;
    try {
      const result = await draft.save();
      if (session !== draft) return;
      if (result.ok) {
        updateFields.forEach((update) => update());
        showStatus("success", () => i18n.t("saved"));
        return;
      }

      let firstError: HTMLElement | undefined;
      for (const [key, code] of Object.entries(result.errors)) {
        const entry = controls.get(key);
        if (!entry) continue;
        entry.errorCode = code;
        entry.error.textContent = formatFieldError(entry.field, code);
        entry.error.hidden = false;
        entry.input.setAttribute("aria-invalid", "true");
        const ids = entry.field.description
          ? `${entry.input.id}-desc ${entry.error.id}`
          : entry.error.id;
        entry.input.setAttribute("aria-describedby", ids);
        if (entry.field.section === "advanced") expandAdvanced(true);
        if (!firstError) {
          firstError = entry.input;
          showStatus("error", () =>
            i18n.format(
              "validationFailed",
              i18n.t(entry.field.label ?? key),
              formatFieldError(entry.field, code)
            )
          );
        }
      }
      fields.inert = false;
      firstError?.scrollIntoView({ block: "nearest" });
      firstError?.focus();
    } catch (error) {
      if (session === draft) showStatus("error", () => i18n.t("saveFailed"));
      log("warn", i18n.t("saveFailed"), error);
    } finally {
      fields.inert = false;
      reset.disabled = save.disabled = false;
    }
  });

  function translateAll() {
    translations.forEach((update) => update());
    for (const entry of controls.values()) entry.refreshError();
    if (statusText) message.textContent = statusText();
  }
  translateAll();
  i18n.subscribe(translateAll);
  store.subscribe((_next, _prev, source) => {
    if (source === "remote") {
      rowUpdaters.forEach((update) => update());
    }
  });

  return () => {
    if (!session) {
      const focused = host.root.activeElement ?? doc.activeElement;
      opener =
        focused instanceof HTMLElement && focused !== host.root.host
          ? focused
          : null;
      session = store.draft();
      expandAdvanced(false);
      clearErrors();
      updateFields.forEach((update) => update());
      form.hidden = false;
    }
    closeButton.focus();
  };
}

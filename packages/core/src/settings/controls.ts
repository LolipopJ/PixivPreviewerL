import { restoreDefaultIcon, undoIcon } from "@previewer/core/host/icons";
import type { I18n } from "@previewer/core/i18n";

import type { SettingField, SettingsStore } from "#settings-store";
import { formatSettingInput } from "#settings-store";

export type SettingControlElement = HTMLInputElement | HTMLSelectElement;

export type SettingsDraft<Fields extends readonly SettingField[]> = ReturnType<
  SettingsStore<Fields>["draft"]
>;

export interface SettingControlEntry {
  field: SettingField;
  input: SettingControlElement;
  error: HTMLElement;
  errorCode?: string;
  syncInput: () => void;
  refreshError: () => void;
}

export function formatFieldError(
  field: SettingField,
  code: string,
  i18n: Pick<I18n, "t" | "format">
): string {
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

export function readControlValue(
  field: SettingField,
  input:
    | Pick<HTMLInputElement, "checked" | "value">
    | Pick<HTMLSelectElement, "value">,
  i18n: Pick<I18n, "t">
): unknown {
  if (field.kind === "boolean") {
    return "checked" in input ? input.checked : Boolean(input.value);
  }
  if (field.kind === "number" && field.allowNullUnlimited) {
    const trimmed = input.value.trim();
    return trimmed.toLowerCase() === i18n.t("unlimited").toLowerCase()
      ? null
      : input.value;
  }
  return input.value;
}

export function writeControlValue(
  field: SettingField,
  input:
    | Pick<HTMLInputElement, "checked" | "value">
    | Pick<HTMLSelectElement, "value">,
  value: unknown
): void {
  if (field.kind === "boolean" && "checked" in input) {
    input.checked = value === true;
    return;
  }
  input.value = String(formatSettingInput(field, value));
}

function createSelectControl(
  doc: Document,
  field: Extract<SettingField, { kind: "select" }>,
  translate: (node: HTMLElement, key: string) => void
): HTMLSelectElement {
  const select = doc.createElement("select");
  for (const choice of field.options) {
    const option = doc.createElement("option");
    option.value = choice.value;
    translate(option, choice.label);
    select.append(option);
  }
  return select;
}

function createBooleanControl(doc: Document): HTMLInputElement {
  const input = doc.createElement("input");
  input.type = "checkbox";
  return input;
}

function createTextControl(
  doc: Document,
  field: Extract<SettingField, { kind: "text" }>,
  registerTranslation: (updater: () => void) => void,
  i18n: I18n
): HTMLInputElement {
  const input = doc.createElement("input");
  input.type = "text";
  if (field.placeholder) {
    const placeholderKey = field.placeholder;
    registerTranslation(() => {
      input.placeholder = i18n.t(placeholderKey);
    });
  }
  return input;
}

function createNumberControl(
  doc: Document,
  field: Extract<SettingField, { kind: "number" }>,
  registerTranslation: (updater: () => void) => void,
  i18n: I18n
): HTMLInputElement {
  const input = doc.createElement("input");
  input.type = "text";
  input.inputMode = field.integer ? "numeric" : "decimal";
  if (field.placeholder) {
    const placeholderKey = field.placeholder;
    registerTranslation(() => {
      input.placeholder = i18n.t(placeholderKey);
    });
  }
  return input;
}

function createFieldInput(
  doc: Document,
  field: SettingField,
  translate: (node: HTMLElement, key: string) => void,
  registerTranslation: (updater: () => void) => void,
  i18n: I18n
): SettingControlElement {
  switch (field.kind) {
    case "select":
      return createSelectControl(doc, field, translate);
    case "boolean":
      return createBooleanControl(doc);
    case "text":
      return createTextControl(doc, field, registerTranslation, i18n);
    case "number":
      return createNumberControl(doc, field, registerTranslation, i18n);
  }
}

export interface RenderSettingFieldRowOptions<
  Fields extends readonly SettingField[],
> {
  doc: Document;
  root: ShadowRoot;
  field: SettingField;
  i18n: I18n;
  translate: (node: HTMLElement, key: string) => void;
  registerTranslation: (updater: () => void) => void;
  getSession: () => SettingsDraft<Fields> | undefined;
  onClearStatus: () => void;
  onSyncAdvancedState: () => void;
}

export function renderSettingFieldRow<Fields extends readonly SettingField[]>({
  doc,
  root,
  field,
  i18n,
  translate,
  registerTranslation,
  getSession,
  onClearStatus,
  onSyncAdvancedState,
}: RenderSettingFieldRowOptions<Fields>) {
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

  const input = createFieldInput(
    doc,
    field,
    translate,
    registerTranslation,
    i18n
  );
  input.id = "pp-setting-" + field.key;
  label.htmlFor = input.id;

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
  if (baseDescribedBy) input.setAttribute("aria-describedby", baseDescribedBy);

  const entry: SettingControlEntry = {
    field,
    input,
    error,
    errorCode: undefined,
    syncInput,
    refreshError() {
      if (!entry.errorCode) return;
      error.textContent = formatFieldError(field, entry.errorCode, i18n);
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
    const session = getSession();
    if (!session) return;
    const dirty = session.dirty(field.key);
    const isDefault = session.isDefault(field.key);
    if (dirty) row.dataset.modified = "true";
    else row.removeAttribute("data-modified");
    restore.hidden = isDefault;
    undo.hidden = !dirty;
    undo.disabled = !dirty;
    onSyncAdvancedState();
  }

  function syncInput() {
    const session = getSession();
    if (!session) return;
    writeControlValue(field, input, session.get(field.key));
    syncRowState();
  }

  function iconButton(
    key: string,
    ariaLabelKey: string,
    icon: string,
    action: () => void
  ) {
    const node = doc.createElement("button");
    node.type = "button";
    node.className = "pp-settings-icon-btn";
    node.innerHTML = icon;
    registerTranslation(() => {
      node.title = i18n.t(key);
      node.setAttribute(
        "aria-label",
        i18n.format(ariaLabelKey, i18n.t(labelKey))
      );
    });
    node.addEventListener("click", action);
    return node;
  }

  const restore = iconButton(
    "restore",
    "restoreField",
    restoreDefaultIcon,
    () => {
      const wasFocused = root.activeElement === restore;
      getSession()?.restore(field.key);
      clearError();
      onClearStatus();
      syncInput();
      if (wasFocused && restore.hidden) input.focus();
    }
  );
  const undo = iconButton("undo", "undoField", undoIcon, () => {
    const wasFocused = root.activeElement === undo;
    getSession()?.undo(field.key);
    clearError();
    onClearStatus();
    syncInput();
    if (wasFocused && undo.hidden) input.focus();
  });
  undo.classList.add("pp-settings-revert-one");
  control.prepend(restore, undo);

  const onChange = () => {
    getSession()?.set(field.key, readControlValue(field, input, i18n));
    clearError();
    onClearStatus();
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

  return {
    row,
    entry,
    syncInput,
    syncFromRemote() {
      const active = root.activeElement === input;
      if (!active || !getSession()?.dirty(field.key)) {
        syncInput();
      } else {
        syncRowState();
      }
    },
  };
}

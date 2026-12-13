import { restoreDefaultIcon, undoIcon } from "@previewer/core/host/icons";
import type { I18n } from "@previewer/core/i18n";
import { rafThrottle } from "@previewer/core/infra/debounce";

import type { SettingField, SettingsStore } from "#settings-store";
import { formatSettingInput } from "#settings-store";

export type SettingControlElement =
  HTMLInputElement | HTMLSelectElement | HTMLDivElement;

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

export function formatFieldLabel(
  field: Pick<SettingField, "key" | "label" | "labelArgs">,
  i18n: Pick<I18n, "t" | "format">
): string {
  const key = field.label ?? field.key;
  if (!field.labelArgs?.length) return i18n.t(key);
  return i18n.format(key, ...field.labelArgs.map((arg) => i18n.t(arg)));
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

const NEW_TIER_COLORS = [
  "#475569",
  "#15803d",
  "#1d4ed8",
  "#dc2626",
  "#9333ea",
  "#0284c7",
  "#d97706",
] as const;

interface DraftColorTier {
  max: string | number;
  color: string;
}

interface DraftColorTiersValue {
  tiers: DraftColorTier[];
  overflowColor: string;
}

function normalizeDraftColorTiers(
  value: unknown,
  fallback: Extract<SettingField, { kind: "color-tiers" }>["defaultValue"]
): DraftColorTiersValue {
  if (typeof value === "object" && value !== null) {
    const candidate = value as {
      tiers?: unknown;
      overflowColor?: unknown;
    };
    if (Array.isArray(candidate.tiers)) {
      return {
        tiers: candidate.tiers.map((item) => {
          const raw = (item ?? {}) as { max?: unknown; color?: unknown };
          return {
            max:
              typeof raw.max === "number" || typeof raw.max === "string"
                ? raw.max
                : "",
            color:
              typeof raw.color === "string" && /^#[0-9a-f]{6}$/i.test(raw.color)
                ? raw.color.toLowerCase()
                : NEW_TIER_COLORS[0],
          };
        }),
        overflowColor:
          typeof candidate.overflowColor === "string" &&
          /^#[0-9a-f]{6}$/i.test(candidate.overflowColor)
            ? candidate.overflowColor.toLowerCase()
            : fallback.overflowColor,
      };
    }
  }
  return {
    tiers: fallback.tiers.map((tier) => ({ ...tier })),
    overflowColor: fallback.overflowColor,
  };
}

function createColorTiersEditor(
  doc: Document,
  field: Extract<SettingField, { kind: "color-tiers" }>,
  registerTranslation: (updater: () => void) => void,
  i18n: I18n,
  onCommit: (next: DraftColorTiersValue) => void
) {
  const container = doc.createElement("div");
  container.className = "pp-color-tiers";
  container.tabIndex = -1;

  const list = doc.createElement("div");
  list.className = "pp-color-tiers-list";

  const overflowRow = doc.createElement("div");
  overflowRow.className = "pp-color-tier-row pp-color-tier-overflow";
  const overflowColorInput = doc.createElement("input");
  overflowColorInput.type = "color";
  overflowColorInput.className = "pp-color-input";
  const overflowLabel = doc.createElement("span");
  overflowLabel.className = "pp-color-tier-overflow-label";
  overflowRow.append(overflowColorInput, overflowLabel);

  const addButton = doc.createElement("button");
  addButton.type = "button";
  addButton.className = "pp-color-tier-add";

  container.append(list, overflowRow, addButton);

  let state: DraftColorTiersValue = {
    tiers: field.defaultValue.tiers.map((tier) => ({ ...tier })),
    overflowColor: field.defaultValue.overflowColor,
  };

  function emit() {
    onCommit({
      tiers: state.tiers.map((tier) => ({ ...tier })),
      overflowColor: state.overflowColor,
    });
  }
  const emitColor = rafThrottle(emit, doc.defaultView, { leading: true });
  function emitImmediate() {
    emitColor.cancel();
    emit();
  }

  function updateRowTranslations() {
    const pickerLabel = i18n.t("favoriteColorPicker");
    const thresholdLabel = i18n.t("favoriteColorThreshold");
    const removeLabel = i18n.t("favoriteColorRemoveTier");
    const unitText = field.unit ? i18n.t(field.unit) : undefined;
    for (const row of list.children) {
      const colorEl = row.querySelector<HTMLInputElement>(".pp-color-input");
      if (colorEl) colorEl.setAttribute("aria-label", pickerLabel);
      const maxEl = row.querySelector<HTMLInputElement>(".pp-color-tier-max");
      if (maxEl) maxEl.setAttribute("aria-label", thresholdLabel);
      const unitEl = row.querySelector<HTMLElement>(".pp-settings-unit");
      if (unitEl && unitText !== undefined) unitEl.textContent = unitText;
      const removeEl = row.querySelector<HTMLButtonElement>(
        ".pp-color-tier-remove"
      );
      if (removeEl) {
        removeEl.title = removeLabel;
        removeEl.setAttribute("aria-label", removeLabel);
      }
    }
    const overflowText = i18n.t("favoriteColorOverflow");
    overflowColorInput.setAttribute("aria-label", overflowText);
    overflowLabel.textContent = overflowText;
    addButton.textContent = "+ " + i18n.t("favoriteColorAddTier");
  }

  function appendTierRow(tier: DraftColorTier, focusMax = false) {
    const tierRow = doc.createElement("div");
    tierRow.className = "pp-color-tier-row";

    const colorInput = doc.createElement("input");
    colorInput.type = "color";
    colorInput.className = "pp-color-input";
    colorInput.value = tier.color;
    colorInput.setAttribute("aria-label", i18n.t("favoriteColorPicker"));
    colorInput.addEventListener("input", () => {
      tier.color = colorInput.value.toLowerCase();
      emitColor();
    });

    const op = doc.createElement("span");
    op.className = "pp-color-tier-op";
    op.textContent = "≤";
    op.setAttribute("aria-hidden", "true");

    const maxInput = doc.createElement("input");
    maxInput.type = "text";
    maxInput.inputMode = "numeric";
    maxInput.className = "pp-color-tier-max";
    maxInput.value = String(tier.max);
    maxInput.setAttribute("aria-label", i18n.t("favoriteColorThreshold"));
    maxInput.addEventListener("input", () => {
      tier.max = maxInput.value;
      emitImmediate();
    });

    const removeButton = doc.createElement("button");
    removeButton.type = "button";
    removeButton.className = "pp-color-tier-remove";
    removeButton.textContent = "×";
    const removeLabel = i18n.t("favoriteColorRemoveTier");
    removeButton.title = removeLabel;
    removeButton.setAttribute("aria-label", removeLabel);
    removeButton.addEventListener("click", () => {
      const index = state.tiers.indexOf(tier);
      if (index !== -1) state.tiers.splice(index, 1);
      tierRow.remove();
      emitImmediate();
    });

    tierRow.append(colorInput, op, maxInput);
    if (field.unit) {
      const unitEl = doc.createElement("span");
      unitEl.className = "pp-settings-unit";
      unitEl.textContent = i18n.t(field.unit);
      tierRow.append(unitEl);
    }
    tierRow.append(removeButton);
    list.append(tierRow);
    if (focusMax) maxInput.focus();
  }

  overflowColorInput.addEventListener("input", () => {
    state.overflowColor = overflowColorInput.value.toLowerCase();
    emitColor();
  });

  addButton.addEventListener("click", () => {
    const last = state.tiers[state.tiers.length - 1];
    const lastNum = last !== undefined ? Number(String(last.max).trim()) : NaN;
    const nextMax =
      Number.isInteger(lastNum) && lastNum >= 0
        ? lastNum > 0
          ? lastNum * 2
          : 100
        : 1000;
    const nextColor =
      NEW_TIER_COLORS[state.tiers.length % NEW_TIER_COLORS.length];
    const tier: DraftColorTier = { max: nextMax, color: nextColor };
    state.tiers.push(tier);
    appendTierRow(tier, true);
    emitImmediate();
  });

  registerTranslation(updateRowTranslations);

  return {
    element: container,
    write(value: unknown) {
      emitColor.cancel();
      state = normalizeDraftColorTiers(value, field.defaultValue);
      list.replaceChildren();
      for (const tier of state.tiers) appendTierRow(tier);
      overflowColorInput.value = state.overflowColor;
    },
  };
}

function createScalarFieldInput(
  doc: Document,
  field: Exclude<SettingField, { kind: "color-tiers" }>,
  translate: (node: HTMLElement, key: string) => void,
  registerTranslation: (updater: () => void) => void,
  i18n: I18n
): HTMLInputElement | HTMLSelectElement {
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
  registerTranslation(() => {
    label.textContent = formatFieldLabel(field, i18n);
  });

  let colorTiersEditor: ReturnType<typeof createColorTiersEditor> | undefined;
  let input: SettingControlElement;
  if (field.kind === "color-tiers") {
    colorTiersEditor = createColorTiersEditor(
      doc,
      field,
      registerTranslation,
      i18n,
      (next) => {
        getSession()?.set(field.key, next);
        clearError();
        onClearStatus();
        syncRowState();
      }
    );
    input = colorTiersEditor.element;
  } else {
    input = createScalarFieldInput(
      doc,
      field,
      translate,
      registerTranslation,
      i18n
    );
  }
  input.id = "pp-setting-" + field.key;
  if (field.kind !== "color-tiers") {
    label.htmlFor = input.id;
  }

  const control = doc.createElement("div");
  control.className = "pp-settings-control";
  if (field.kind !== "color-tiers") {
    control.append(input);
    if (field.kind === "number" && field.unit) {
      const unitEl = doc.createElement("span");
      unitEl.className = "pp-settings-unit";
      translate(unitEl, field.unit);
      control.append(unitEl);
    }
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
    if (colorTiersEditor) {
      colorTiersEditor.write(session.get(field.key));
    } else {
      writeControlValue(
        field,
        input as HTMLInputElement | HTMLSelectElement,
        session.get(field.key)
      );
    }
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
        i18n.format(ariaLabelKey, formatFieldLabel(field, i18n))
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

  if (field.kind !== "color-tiers") {
    const scalarInput = input as HTMLInputElement | HTMLSelectElement;
    const onChange = () => {
      const nextValue = readControlValue(field, scalarInput, i18n);
      if (
        field.kind === "boolean" &&
        nextValue === true &&
        field.beforeEnable
      ) {
        const guardError = field.beforeEnable();
        if (guardError) {
          writeControlValue(field, scalarInput, false);
          getSession()?.set(field.key, false);
          entry.errorCode = guardError;
          error.textContent = formatFieldError(field, guardError, i18n);
          error.hidden = false;
          input.setAttribute("aria-invalid", "true");
          input.setAttribute(
            "aria-describedby",
            baseDescribedBy ? baseDescribedBy + " " + error.id : error.id
          );
          onClearStatus();
          syncRowState();
          return;
        }
      }
      getSession()?.set(field.key, nextValue);
      clearError();
      onClearStatus();
      syncRowState();
    };
    scalarInput.addEventListener("input", onChange);
    if (field.kind === "select" || field.kind === "boolean") {
      scalarInput.addEventListener("change", onChange);
    }
  }

  mainRow.append(label, control);
  row.append(mainRow);
  if (descEl) row.append(descEl);
  if (colorTiersEditor) row.append(colorTiersEditor.element);
  row.append(error);

  return {
    row,
    entry,
    syncInput,
    syncFromRemote() {
      const active =
        root.activeElement === input ||
        (root.activeElement !== null && input.contains(root.activeElement));
      if (!active || !getSession()?.dirty(field.key)) {
        syncInput();
      } else {
        syncRowState();
      }
    },
  };
}

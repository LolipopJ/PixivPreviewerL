import type { UiHost } from "@previewer/core/host";
import type { I18n } from "@previewer/core/i18n";
import { addShadowStyle } from "@previewer/core/infra/dom";
import { createLogger } from "@previewer/core/infra/logger";

import type { SettingControlEntry } from "#settings-controls";
import {
  formatFieldError,
  formatFieldLabel,
  renderSettingFieldRow,
} from "#settings-controls";
import type { SettingField, SettingsStore } from "#settings-store";
import { settingsPanelCss } from "#settings-styles";

export function mountSettingsPanel<Fields extends readonly SettingField[]>(
  host: UiHost,
  store: SettingsStore<Fields>,
  i18n: I18n
) {
  addShadowStyle(host.root, settingsPanelCss);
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
  const controls = new Map<string, SettingControlEntry>();
  const rowUpdaters: Array<() => void> = [];
  let session: ReturnType<typeof store.draft> | undefined;
  let opener: HTMLElement | null = null;
  let statusText: (() => string) | undefined;

  function registerTranslation(updater: () => void) {
    translations.push(updater);
  }

  function translate(node: HTMLElement, key: string) {
    registerTranslation(() => {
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

    const rendered = renderSettingFieldRow<Fields>({
      doc,
      root: host.root,
      field,
      i18n,
      translate,
      registerTranslation,
      getSession: () => session,
      onClearStatus: clearStatus,
      onSyncAdvancedState: syncAdvancedState,
    });
    section.append(rendered.row);
    controls.set(field.key, rendered.entry);
    updateFields.push(rendered.syncInput);
    rowUpdaters.push(rendered.syncFromRemote);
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
        entry.error.textContent = formatFieldError(entry.field, code, i18n);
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
              formatFieldLabel(entry.field, i18n),
              formatFieldError(entry.field, code, i18n)
            )
          );
        }
      }
      fields.inert = false;
      firstError?.scrollIntoView({ block: "nearest" });
      firstError?.focus();
    } catch (error) {
      if (session === draft) showStatus("error", () => i18n.t("saveFailed"));
      log.w(i18n.t("saveFailed"), error);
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

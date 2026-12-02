import type { UiHost } from "@previewer/core/host";
import type { I18n } from "@previewer/core/i18n";
import { addShadowStyle } from "@previewer/core/infra/dom";

const UPGRADE_STYLE = `
  #pp-upgrade-panel {
    --pp-upgrade-bg: #fff;
    --pp-upgrade-fg: #222;
    --pp-upgrade-border: #ddd;
    --pp-upgrade-action: #006eb8;
    position: fixed;
    right: 20px;
    bottom: 20px;
    z-index: 100001;
    pointer-events: auto;
    display: flex;
    flex-direction: column;
    width: min(420px, calc(100vw - 24px));
    max-height: min(480px, calc(100vh - 24px));
    box-sizing: border-box;
    border: 1px solid var(--pp-upgrade-border);
    border-radius: 12px;
    background: var(--pp-upgrade-bg);
    color: var(--pp-upgrade-fg);
    box-shadow: 0 12px 36px rgba(0, 0, 0, .24);
    font: 14px/1.6 sans-serif;
  }
  #pp-upgrade-panel *, #pp-upgrade-panel *::before, #pp-upgrade-panel *::after {
    box-sizing: border-box;
  }
  #pp-upgrade-panel header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--pp-upgrade-border);
    flex-shrink: 0;
  }
  #pp-upgrade-panel h2 {
    margin: 0;
    font-size: 16px;
    line-height: 1.4;
    color: inherit;
  }
  #pp-upgrade-panel .pp-upgrade-body {
    padding: 12px 16px;
    overflow-y: auto;
    overscroll-behavior: contain;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  #pp-upgrade-panel p {
    margin: 0;
  }
  #pp-upgrade-panel a {
    color: var(--pp-upgrade-action);
    text-decoration: none;
  }
  #pp-upgrade-panel a:hover {
    text-decoration: underline;
  }
  #pp-upgrade-panel button {
    border: 1px solid var(--pp-upgrade-border);
    border-radius: 6px;
    padding: 4px 8px;
    background: var(--pp-upgrade-bg);
    color: var(--pp-upgrade-fg);
    cursor: pointer;
    font: 13px/1.45 sans-serif;
    white-space: nowrap;
    flex-shrink: 0;
  }
  #pp-upgrade-panel button:hover {
    border-color: var(--pp-upgrade-action);
  }
  #pp-upgrade-panel button:focus-visible,
  #pp-upgrade-panel a:focus-visible {
    outline: 2px solid var(--pp-upgrade-action);
    outline-offset: 2px;
  }
  @media (prefers-color-scheme: dark) {
    #pp-upgrade-panel {
      --pp-upgrade-bg: #222;
      --pp-upgrade-fg: #eee;
      --pp-upgrade-border: #444;
      --pp-upgrade-action: #4ea8de;
    }
  }
`;

const styledRoots = new WeakSet<ShadowRoot>();

function buildUpgradeLinks(
  i18n: I18n
): Record<string, { url: string; label: string }> {
  return {
    "%1": {
      url: "https://greasyfork.org/scripts/30766-pixiv-previewer",
      label: "Pixiv Previewer",
    },
    "%2": {
      url: "https://greasyfork.org/scripts/30766-pixiv-previewer/feedback",
      label: i18n.t("upgrade_feedback"),
    },
    "%3": {
      url: "https://github.com/Ocrosoft/PixivPreviewer/issues",
      label: i18n.t("upgrade_issue"),
    },
    "%4": {
      url: "https://github.com/LolipopJ/PixivPreviewerL/blob/master/apps/pixiv/CHANGELOG.md",
      label: i18n.t("upgrade_versions"),
    },
  };
}

function renderUpgradeBody(doc: Document, container: HTMLElement, i18n: I18n) {
  const raw = i18n.t("upgrade_body");
  const links = buildUpgradeLinks(i18n);
  const paragraphs = Array.from(
    raw.matchAll(/<p>([\s\S]*?)<\/p>/g),
    (m) => m[1]
  );
  const blocks = paragraphs.length > 0 ? paragraphs : [raw];
  const nodes = blocks.map((segment) => {
    const p = doc.createElement("p");
    for (const part of segment.split(/(%[1-4])/g)) {
      const linkDef = links[part];
      if (linkDef) {
        const anchor = doc.createElement("a");
        anchor.href = linkDef.url;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        anchor.textContent = linkDef.label;
        p.append(anchor);
      } else if (part) {
        p.append(doc.createTextNode(part));
      }
    }
    return p;
  });
  container.replaceChildren(...nodes);
}

export function showUpgradeNotice(
  host: UiHost,
  i18n: I18n,
  version: string,
  onClose: () => void
) {
  const root = host.root;
  const doc = root.ownerDocument;
  if (!styledRoots.has(root)) {
    addShadowStyle(root, UPGRADE_STYLE);
    styledRoots.add(root);
  }

  root.getElementById("pp-upgrade-panel")?.remove();

  const headingId = "pp-upgrade-heading";
  const panel = doc.createElement("div");
  panel.id = "pp-upgrade-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "false");
  panel.setAttribute("aria-labelledby", headingId);

  const header = doc.createElement("header");
  const heading = doc.createElement("h2");
  heading.id = headingId;
  const closeButton = doc.createElement("button");
  closeButton.type = "button";
  const body = doc.createElement("div");
  body.className = "pp-upgrade-body";

  const renderTexts = () => {
    heading.textContent = i18n.format("install_title", version);
    closeButton.textContent = i18n.t("close");
    closeButton.setAttribute("aria-label", i18n.t("close"));
    renderUpgradeBody(doc, body, i18n);
  };
  renderTexts();
  const unsubscribe = i18n.subscribe(renderTexts);

  const close = () => {
    unsubscribe();
    onClose();
    panel.remove();
  };

  closeButton.addEventListener("click", close);
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  });

  header.append(heading, closeButton);
  panel.append(header, body);
  root.append(panel);
  return close;
}

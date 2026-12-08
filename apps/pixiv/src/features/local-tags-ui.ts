import { trashIcon } from "@previewer/core/host/icons";
import { injectStyle } from "@previewer/core/infra/dom";

import { LOCAL_TAGS_STYLE_ID } from "../constants";
import Texts, { formatText } from "../i18n";
import settingsIcon from "../icons/settings.svg";
import { getTagCurrentTotal, getTagDetails } from "../services/tags";
import { getLocalTagColor } from "../utils/tag-colors";
import {
  getLocalTag,
  getLocalTagState,
  getSortedLocalTags,
  getTagFromPath,
  hasLocalTag,
  type LocalTag,
  moveLocalTag,
  removeLocalTag,
  renameLocalTag,
  setLocalTagAutoSort,
} from "../utils/tags";

export const TAG_LINK_SELECTOR =
  'a[href*="/tags/"]:not(nav > a, .gtm-new-work-tag-event-click, .gtm-new-work-translate-tag-event-click, .gtm-new-work-tag-thumbnail-event-click, [data-ga4-label="tab_link"], [data-ga4-label="suggest_chip"], [data-ga4-label="delete_button"], [data-ga4-label="submit_button"])';

// Pixiv 的收藏标签按钮按网页语言显示文案。
export const PIXIV_FAVORITE_TAG_BUTTON_LABELS = [
  /^(?:编辑|編輯|(?:添加|新增)(?:进|到|至))(?:喜欢|喜爱|喜歡|喜愛)的(?:标签|標籤)$/,
  /^(?:Add to (?:your )?(?:favorites|favorite tags)|Edit (?:your )?favorite tags)$/i,
  /^お気に入り(?:に登録|タグを編集)$/,
  /^즐겨찾기(?:에 등록| 태그를 편집)$/,
];

export const POPOVER_ID = "pp-local-tag-popover";
export const MANAGER_ID = "pp-local-tags-manager";
export const STRIP_CLASS = "pp-local-tags";

export interface PopoverPositionMetrics {
  linkOffsetLeft: number;
  linkOffsetTop: number;
  linkHeight: number;
  scrollLeft: number;
  scrollTop: number;
  viewportWidth: number;
  viewportHeight: number;
  popoverWidth: number;
  popoverHeight: number;
}

export const isFavoriteTagButtonLabel = (label: string): boolean => {
  const trimmed = label.trim();
  return PIXIV_FAVORITE_TAG_BUTTON_LABELS.some((pattern) =>
    pattern.test(trimmed)
  );
};

export const isLocalTagStripHostPath = (pathname: string): boolean => {
  const normalized = pathname.replace(/^\/en(?=\/|$)/, "") || "/";
  return /^\/(?:illustration\/?|manga\/?|cate_r18\.php)?$/.test(normalized);
};

export const extractArtworkIdFromThumbnail = (
  thumbnailUrl: string
): string | null =>
  thumbnailUrl.match(/\/(\d+)(?:-[\da-zA-Z]+)?_p\d+/)?.[1] ?? null;

export const calculatePopoverPosition = ({
  linkOffsetLeft,
  linkOffsetTop,
  linkHeight,
  scrollLeft,
  scrollTop,
  viewportWidth,
  viewportHeight,
  popoverWidth,
  popoverHeight,
}: PopoverPositionMetrics): { left: number; top: number } => {
  const linkTop = linkOffsetTop - scrollTop;
  const linkBottom = linkTop + linkHeight;
  const left = Math.max(
    12,
    Math.min(linkOffsetLeft - scrollLeft, viewportWidth - popoverWidth - 12)
  );
  const top =
    linkBottom + popoverHeight + 8 <= viewportHeight - 12
      ? linkBottom + 8
      : Math.max(12, linkTop - popoverHeight - 8);
  return { left, top };
};

export const injectLocalTagsStyles = () => {
  injectStyle(
    `
    #${POPOVER_ID}, #${MANAGER_ID}, .${STRIP_CLASS} {
      --pp-tag-bg: #fff; --pp-tag-fg: #333; --pp-tag-muted: #666;
      --pp-tag-border: #ddd; --pp-tag-chip: #f0f6fa;
      --pp-tag-danger: #dc2626; --pp-tag-danger-hover: #b91c1c;
      color: var(--pp-tag-fg); font: 14px/1.5 sans-serif;
      box-sizing: border-box;
    }
    #${POPOVER_ID} *, #${MANAGER_ID} *, .${STRIP_CLASS} * { box-sizing: border-box; }
    #${POPOVER_ID} {
      position: fixed; z-index: 100000; width: min(340px, calc(100vw - 24px));
      max-height: calc(100vh - 24px); overflow: auto; padding: 0;
      background: var(--pp-tag-bg); border: 1px solid var(--pp-tag-border);
      border-radius: 12px; box-shadow: 0 8px 32px #0003;
    }
    #${POPOVER_ID}[hidden] { display: none; }
    #${POPOVER_ID} .pp-tag-preview {
      display: block; height: 200px; overflow: hidden;
      border-radius: 11px 11px 0 0; background: var(--pp-tag-chip);
    }
    #${POPOVER_ID} .pp-tag-preview:focus-visible { outline-offset: -2px; }
    #${POPOVER_ID} img { display: block; width: 100%; height: 100%; object-fit: cover; }
    #${POPOVER_ID} img[hidden] { display: none; }
    #${POPOVER_ID} .pp-tag-content { padding: 16px; }
    #${POPOVER_ID} h2, #${MANAGER_ID} h2 { font-size: 18px; margin: 0 0 12px; overflow-wrap: anywhere; }
    #${POPOVER_ID} p { margin: 12px 0; white-space: pre-wrap; overflow-wrap: anywhere; }
    #${POPOVER_ID} .pp-tag-stats { color: var(--pp-tag-muted); font-size: 13px; }
    #${POPOVER_ID} .pp-tag-stats[hidden] { display: none; }
    #${POPOVER_ID} button, #${MANAGER_ID} button, .${STRIP_CLASS} button,
    .${STRIP_CLASS} a {
      border: 1px solid var(--pp-tag-border); border-radius: 6px;
      padding: 6px 10px; color: var(--pp-tag-fg); background: var(--pp-tag-chip);
      cursor: pointer; font: inherit; text-decoration: none; white-space: nowrap;
    }
    #${POPOVER_ID} button:hover, #${MANAGER_ID} button:hover,
    .${STRIP_CLASS} button:hover, .${STRIP_CLASS} a:hover { border-color: #0096fa; }
    #${MANAGER_ID} button.pp-tag-danger {
      color: #fff; background: var(--pp-tag-danger); border-color: var(--pp-tag-danger);
    }
    #${MANAGER_ID} button.pp-tag-danger:hover {
      background: var(--pp-tag-danger-hover); border-color: var(--pp-tag-danger-hover);
    }
    #${MANAGER_ID} button.pp-tag-icon, .${STRIP_CLASS} button.pp-tag-icon {
      display: inline-flex; align-items: center; justify-content: center;
      width: 32px; flex-shrink: 0; padding: 6px;
    }
    #${MANAGER_ID} .pp-tag-icon svg, .${STRIP_CLASS} .pp-tag-icon svg {
      width: 18px; height: 18px;
    }
    #${POPOVER_ID} :focus-visible, #${MANAGER_ID} :focus-visible,
    .${STRIP_CLASS} :focus-visible { outline: 2px solid #0096fa; outline-offset: 2px; }
    #${MANAGER_ID} {
      width: min(720px, calc(100vw - 32px)); max-height: calc(100vh - 48px);
      padding: 24px; border: 1px solid var(--pp-tag-border); border-radius: 12px;
      background: var(--pp-tag-bg); overflow: auto;
    }
    #${MANAGER_ID}::backdrop { background: #0006; }
    #${MANAGER_ID} header { display: flex; align-items: start; justify-content: space-between; gap: 16px; }
    #${MANAGER_ID} label { display: flex; align-items: center; gap: 8px; }
    #${MANAGER_ID} ul { list-style: none; padding: 0; margin: 16px 0 0; }
    #${MANAGER_ID} li { padding: 12px 0; border-top: 1px solid var(--pp-tag-border); }
    #${MANAGER_ID} li.pp-tag-dragging { opacity: .4; }
    #${MANAGER_ID} .pp-tag-heading { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
    #${MANAGER_ID} .pp-tag-metadata { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    #${MANAGER_ID} a { color: inherit; text-decoration: none; }
    #${MANAGER_ID} a:hover { text-decoration: underline; }
    #${MANAGER_ID} .pp-tag-drag {
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
      width: 28px; height: 28px; padding: 0; cursor: grab;
    }
    #${MANAGER_ID} .pp-tag-drag:active { cursor: grabbing; }
    #${MANAGER_ID} .pp-tag-drag::before {
      content: ""; width: 2px; height: 2px; margin: -10px 5px 0 0;
      background: currentColor; border-radius: 50%;
      box-shadow: 5px 0, 0 5px, 5px 5px, 0 10px, 5px 10px;
    }
    #${MANAGER_ID} form { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    #${MANAGER_ID} input[type=text] {
      flex: 1; min-width: 120px; padding: 7px 10px; border: 1px solid var(--pp-tag-border);
      border-radius: 6px; color: var(--pp-tag-fg); background: var(--pp-tag-bg); font: inherit;
    }
    #${MANAGER_ID} small { color: var(--pp-tag-muted); margin-bottom: 8px; overflow-wrap: anywhere; }
    #${MANAGER_ID} button:disabled { opacity: .4; cursor: default; }
    .${STRIP_CLASS} { display: inline-flex; align-items: center; gap: 8px; margin-right: 8px; flex-shrink: 0; }
    .${STRIP_CLASS} [data-tag-links] { display: inline-flex; gap: 8px; }
    .${STRIP_CLASS} a { display: inline-flex; flex-direction: column; justify-content: center; line-height: 1.35; }
    .${STRIP_CLASS} a span { font-size: 14px; font-weight: bold; }
    .${STRIP_CLASS} a small { font-size: 10px; color: inherit; }
    @media (prefers-color-scheme: dark) {
      #${POPOVER_ID}, #${MANAGER_ID}, .${STRIP_CLASS} {
        --pp-tag-bg: #222; --pp-tag-fg: #eee; --pp-tag-muted: #aaa;
        --pp-tag-border: #555; --pp-tag-chip: #303c45;
      }
    }
  `,
    LOCAL_TAGS_STYLE_ID
  );
};

const createButton = (label: string, onClick: () => void) => {
  return $("<button>")
    .attr("type", "button")
    .text(label)
    .css("height", "100%")
    .on("click", onClick);
};

const createIconButton = (label: string, icon: string, onClick: () => void) =>
  createButton(label, onClick)
    .addClass("pp-tag-icon")
    .attr({ title: label, "aria-label": label })
    .html(icon)
    .css("height", "32px");

const createTagLink = ({ tag, label }: Pick<LocalTag, "tag" | "label">) => {
  const background = getLocalTagColor(tag);
  const link = $("<a>")
    .attr({
      href: `/tags/${encodeURIComponent(tag)}`,
      title: tag,
    })
    .css({
      backgroundColor: background,
      color: "#fff",
    })
    .append($("<span>").text(label || tag));
  if (label) link.append($("<small>").text(tag));
  return link;
};

export const getTagLink = (target: EventTarget | null) => {
  if (!(target instanceof Element)) return null;
  const link = $(target).closest<HTMLAnchorElement>(TAG_LINK_SELECTOR).get(0);
  if (!link) return null;
  const url = new URL($(link).prop("href"));
  if (url.origin !== location.origin) return null;
  return getTagFromPath(url.pathname) ? link : null;
};

export interface LocalTagPopoverDeps {
  isDisposed: () => boolean;
  isManagerOpen: () => boolean;
  getAddingTag: () => string | null;
  onAddTag: (tag: string, button: JQuery<HTMLElement>) => void;
  onScrollHide: () => void;
}

export interface LocalTagPopoverController {
  element: JQuery<HTMLElement>;
  getActiveLink: () => HTMLAnchorElement | null;
  getActiveTag: () => string | null;
  isActionButton: (button?: JQuery<HTMLElement>) => boolean;
  show: (link: HTMLAnchorElement) => Promise<void>;
  hide: () => void;
  position: () => void;
  updateAction: () => void;
  destroy: () => void;
}

export const createLocalTagPopover = (
  deps: LocalTagPopoverDeps
): LocalTagPopoverController => {
  const popover = $("<div>")
    .attr({ id: POPOVER_ID, role: "dialog", "aria-label": Texts.tag_details })
    .prop("hidden", true);
  const preview = $("<a>").attr({
    class: "pp-tag-preview",
    target: "_blank",
    rel: "noopener noreferrer",
    "aria-label": Texts.tag_openPreview,
  });
  const thumbnail = $("<img>").appendTo(preview);
  const content = $("<div>").addClass("pp-tag-content");
  const title = $("<h2>");
  const abstract = $("<p>").attr("aria-live", "polite");
  const stats = $("<p>")
    .addClass("pp-tag-stats")
    .attr("aria-live", "polite")
    .prop("hidden", true);
  thumbnail.on("error", () => {
    thumbnail.prop("hidden", true);
    preview.removeAttr("href");
  });

  let activeLink: HTMLAnchorElement | null = null;
  let activeTag: string | null = null;
  let scrollParents = $<HTMLElement>();

  const action = createButton(Texts.tag_add, () => {
    if (activeTag) deps.onAddTag(activeTag, action);
  });
  content.append(title, abstract, stats, action);
  popover.append(preview, content);
  popover.appendTo("body");

  const hide = () => {
    popover.prop("hidden", true);
    scrollParents.off("scroll.ppLocalTags");
    scrollParents = $<HTMLElement>();
    activeLink = null;
    activeTag = null;
  };

  const updateAction = () => {
    const pending = !!activeTag && deps.getAddingTag() === activeTag;
    action
      .prop("hidden", !activeTag || hasLocalTag(activeTag))
      .prop("disabled", pending)
      .text(pending ? Texts.tag_adding : Texts.tag_add);
  };

  const position = () => {
    if (!activeLink || popover.prop("hidden")) return;
    const link = $(activeLink);
    const offset = link.offset()!;
    const viewport = $(window);
    const coords = calculatePopoverPosition({
      linkOffsetLeft: offset.left,
      linkOffsetTop: offset.top,
      linkHeight: link.outerHeight()!,
      scrollLeft: viewport.scrollLeft()!,
      scrollTop: viewport.scrollTop()!,
      viewportWidth: viewport.width()!,
      viewportHeight: viewport.height()!,
      popoverWidth: popover.outerWidth()!,
      popoverHeight: popover.outerHeight()!,
    });
    popover.css(coords);
  };

  const updateStats = async (tag: string, link: HTMLAnchorElement) => {
    if (!hasLocalTag(tag)) return;

    // 请求本身会更新 lastTotal，先保存旧值用于计算新增作品数。
    const lastTotal = getLocalTag(tag)?.lastTotal;
    stats.text(formatText(Texts.tag_total, lastTotal ?? "-"));
    stats.prop("hidden", false);

    try {
      const total = await getTagCurrentTotal(tag);
      if (
        deps.isDisposed() ||
        total === undefined ||
        activeLink !== link ||
        activeTag !== tag
      )
        return;
      if (lastTotal === undefined) {
        stats.text(formatText(Texts.tag_total, total));
      } else {
        const added = total - lastTotal;
        stats.text(
          added >= 0
            ? formatText(Texts.tag_totalAdded, total, added)
            : formatText(Texts.tag_totalRemoved, total, -added)
        );
      }
      position();
    } catch {
      // 统计信息加载失败时不影响标签详情展示。
    }
  };

  const show = async (link: HTMLAnchorElement) => {
    if (deps.isDisposed()) return;
    const tag = getTagFromPath(new URL($(link).prop("href")).pathname);
    if (!tag || !$.contains($("html").get(0)!, link) || deps.isManagerOpen())
      return;
    activeLink = link;
    activeTag = tag;
    title.text(tag);
    abstract.text(Texts.tag_loadingDetails);
    stats.prop("hidden", true).text("");
    thumbnail.prop("hidden", true).removeAttr("src");
    preview.removeAttr("href");
    popover.prop("hidden", false);
    // scroll 不冒泡，直接监听悬浮标签的祖先，保持滚动时关闭浮层。
    scrollParents.off("scroll.ppLocalTags");
    scrollParents = $(link).parents();
    scrollParents.on("scroll.ppLocalTags", deps.onScrollHide);
    updateAction();
    position();
    void updateStats(tag, link);
    try {
      const details = await getTagDetails(tag);
      // 旧请求完成或功能已停用时，不能覆盖或恢复展示
      if (deps.isDisposed() || activeLink !== link || activeTag !== tag) return;
      title.text(details.tag || tag);
      abstract.text(details.abstract || Texts.tag_noDescription);
      if (details.thumbnail) {
        const artworkId = extractArtworkIdFromThumbnail(details.thumbnail);
        if (artworkId)
          preview.attr("href", `https://www.pixiv.net/artworks/${artworkId}`);
        thumbnail
          .attr({
            alt: formatText(Texts.tag_thumbnail, details.tag || tag),
            src: details.thumbnail,
          })
          .prop("hidden", false);
      }
    } catch {
      if (deps.isDisposed() || activeLink !== link || activeTag !== tag) return;
      abstract.text(Texts.tag_loadFailed);
    }
    if (!deps.isDisposed()) position();
  };

  const destroy = () => {
    scrollParents.off("scroll.ppLocalTags");
    scrollParents = $<HTMLElement>();
    activeLink = null;
    activeTag = null;
    popover.remove();
  };

  return {
    element: popover,
    getActiveLink: () => activeLink,
    getActiveTag: () => activeTag,
    isActionButton: (button) => button === action,
    show,
    hide,
    position,
    updateAction,
    destroy,
  };
};

export interface LocalTagsManagerDeps {
  onRefresh: () => void;
}

export interface LocalTagsManagerController {
  element: JQuery<HTMLDialogElement>;
  isOpen: () => boolean;
  open: () => void;
  close: () => void;
  render: () => void;
  destroy: () => void;
}

export const createLocalTagsManager = (
  deps: LocalTagsManagerDeps
): LocalTagsManagerController => {
  const manager = $<HTMLDialogElement>("<dialog>")
    .attr({
      id: MANAGER_ID,
      closedby: "any",
      "aria-labelledby": "pp-local-tags-heading",
    })
    .appendTo("body");

  const isOpen = () => Boolean(manager.prop("open"));

  const close = () => {
    if (isOpen()) manager.get(0)!.close();
  };

  const render = () => {
    const focusKey = manager.find(":focus").attr("data-focus-key");
    const drafts = new Map(
      manager
        .find('input[type="text"]')
        .toArray()
        .filter((input) => $(input).val() !== $(input).prop("defaultValue"))
        .map((input) => [
          $(input).attr("data-focus-key"),
          $(input).val() as string,
        ])
    );
    manager.empty();
    const header = $("<header>");
    const heading = $("<h2>")
      .attr("id", "pp-local-tags-heading")
      .text(Texts.tag_manage);
    header.append(
      heading,
      createButton(Texts.close, () => manager.get(0)!.close())
    );
    const sortLabel = $("<label>");
    const autoSort = $("<input>")
      .attr({ type: "checkbox", "data-focus-key": "auto-sort" })
      .prop("checked", getLocalTagState().autoSort);
    autoSort.on("change", () => {
      setLocalTagAutoSort(autoSort.prop("checked"));
      deps.onRefresh();
    });
    sortLabel.append(autoSort, Texts.tag_autoSort);
    manager.append(header, sortLabel);
    const tags = getSortedLocalTags();
    if (!tags.length) {
      manager.append($("<p>").text(Texts.tag_empty));
    }
    const list = $("<ul>");
    let draggedRow: JQuery<HTMLLIElement> | null = null;
    list.on("drop", (event) => {
      if (!draggedRow) return;
      event.preventDefault();
      moveLocalTag(
        draggedRow.attr("data-tag")!,
        list.children().index(draggedRow)
      );
      draggedRow = null;
      deps.onRefresh();
    });
    tags.forEach((item, index) => {
      const row = $<HTMLLIElement>("<li>").attr("data-tag", item.tag);
      const metadata = $("<div>")
        .addClass("pp-tag-metadata")
        .append(
          $("<a>")
            .attr({
              href: `/tags/${encodeURIComponent(item.tag)}`,
              target: "_blank",
              rel: "noopener noreferrer",
            })
            .text(item.tag),
          $("<small>").text(` · ${formatText(Texts.tag_visits, item.visits)}`)
        );
      const rowHeading = $("<div>").addClass("pp-tag-heading");
      if (!autoSort.prop("checked")) {
        const handle = $("<button>")
          .attr({
            type: "button",
            draggable: "true",
            title: Texts.tag_dragSort,
            "aria-label": formatText(Texts.tag_reorder, item.label || item.tag),
            "data-focus-key": `sort:${item.tag}`,
          })
          .addClass("pp-tag-drag")
          .on("dragstart", (event) => {
            draggedRow = row;
            const transfer = (event.originalEvent as DragEvent).dataTransfer!;
            transfer.effectAllowed = "move";
            transfer.setData("text/plain", item.tag);
            transfer.setDragImage(row.get(0)!, 0, 0);
            row.addClass("pp-tag-dragging");
          })
          .on("dragend", () => {
            if (!draggedRow) return;
            draggedRow = null;
            deps.onRefresh();
          })
          .on("keydown", (event) => {
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
            event.preventDefault();
            moveLocalTag(item.tag, index + (event.key === "ArrowUp" ? -1 : 1));
            deps.onRefresh();
          });
        rowHeading.append(handle);
        row.on("dragover", (event) => {
          if (!draggedRow) return;
          event.preventDefault();
          (event.originalEvent as DragEvent).dataTransfer!.dropEffect = "move";
          if (draggedRow.is(row)) return;
          const { top, height } = row.get(0)!.getBoundingClientRect();
          if ((event.originalEvent as DragEvent).clientY < top + height / 2) {
            row.before(draggedRow);
          } else {
            row.after(draggedRow);
          }
        });
      }
      rowHeading.append(metadata);
      const form = $("<form>");
      const input = $("<input>")
        .attr({
          type: "text",
          placeholder: Texts.tag_labelPlaceholder,
          "aria-label": formatText(Texts.tag_label, item.tag),
          "data-focus-key": `label:${item.tag}`,
        })
        .prop("defaultValue", item.label)
        .val(drafts.get(`label:${item.tag}`) ?? item.label);
      const save = $("<button>")
        .attr({ type: "submit", "data-focus-key": `save:${item.tag}` })
        .text(Texts.tag_saveLabel);
      form.on("submit", (event) => {
        event.preventDefault();
        const label = (input.val() as string).trim();
        renameLocalTag(item.tag, label);
        input.val(label).prop("defaultValue", label);
        deps.onRefresh();
      });
      const up = createButton(Texts.tag_moveUp, () => {
        moveLocalTag(item.tag, index - 1);
        deps.onRefresh();
      });
      const down = createButton(Texts.tag_moveDown, () => {
        moveLocalTag(item.tag, index + 1);
        deps.onRefresh();
      });
      up.attr({
        "data-focus-key": `up:${item.tag}`,
        "aria-label": formatText(Texts.tag_moveUpNamed, item.label || item.tag),
      }).prop({ hidden: autoSort.prop("checked"), disabled: index === 0 });
      down
        .attr({
          "data-focus-key": `down:${item.tag}`,
          "aria-label": formatText(
            Texts.tag_moveDownNamed,
            item.label || item.tag
          ),
        })
        .prop({
          hidden: autoSort.prop("checked"),
          disabled: index === tags.length - 1,
        });
      const remove = createIconButton(
        formatText(Texts.tag_remove, item.label || item.tag),
        trashIcon,
        () => {
          removeLocalTag(item.tag);
          deps.onRefresh();
        }
      ).addClass("pp-tag-danger");
      form.append(input, save, up, down, remove);
      row.append(rowHeading, form);
      list.append(row);
    });
    manager.append(list);
    if (focusKey) {
      manager
        .find("[data-focus-key]")
        .filter((_, element) => $(element).attr("data-focus-key") === focusKey)
        .trigger("focus");
    }
  };

  const open = () => {
    if (!isOpen()) manager.empty();
    render();
    if (!isOpen()) manager.get(0)!.showModal();
  };

  const destroy = () => {
    close();
    manager.remove();
  };

  return {
    element: manager,
    isOpen,
    open,
    close,
    render,
    destroy,
  };
};

export interface LocalTagStripDeps {
  onOpenManager: () => void;
  onAddTag: (tag: string, button: JQuery<HTMLElement>) => void;
}

export interface LocalTagStripController {
  refreshAll: () => void;
  mountEntries: () => void;
  removeAll: () => void;
}

export const createLocalTagStripController = (
  deps: LocalTagStripDeps
): LocalTagStripController => {
  const renderStrip = (strip: JQuery) => {
    strip.empty();
    const tag = getTagFromPath(location.pathname);
    if (tag) {
      if (hasLocalTag(tag)) {
        strip.append(createButton(Texts.tag_manage, deps.onOpenManager));
      } else {
        const addButton = createButton(Texts.tag_add, () =>
          deps.onAddTag(tag, addButton)
        );
        strip.append(addButton);
      }
      return;
    }
    const tags = getSortedLocalTags();
    strip.append(
      tags.length >= 10
        ? createIconButton(Texts.tag_manage, settingsIcon, deps.onOpenManager)
        : createButton(Texts.tag_manage, deps.onOpenManager)
    );
    const links = $("<span>").attr("data-tag-links", "");
    links.append(...tags.map(createTagLink));
    strip.append(links);
  };

  const mountStrip = (parent: JQuery, before: JQuery) => {
    if (parent.children(`.${STRIP_CLASS}`).length) return;
    const strip = $(parent.is("ul") ? "<li>" : "<span>").addClass(STRIP_CLASS);
    renderStrip(strip);
    before.before(strip);
  };

  const mountEntries = () => {
    if ($(`.${STRIP_CLASS}`).length) return;
    if (getTagFromPath(location.pathname)) {
      const edit = $("button")
        .filter((_, button) => isFavoriteTagButtonLabel($(button).text()))
        .first();
      if (edit.length) mountStrip(edit.parent(), edit);
    } else if (isLocalTagStripHostPath(location.pathname)) {
      const firstTag = $(TAG_LINK_SELECTOR)
        .filter(
          (_, link) =>
            !$(link).closest(`.${STRIP_CLASS}, header`).length &&
            !!getTagLink(link)
        )
        .first();
      if (!firstTag.length) return;
      let first = firstTag;
      let parent = firstTag.parent();
      // 找到标签行，不依赖 Pixiv 会变化的 CSS 类名，也不进入作品列表。
      while (parent.length && !parent.is("body")) {
        if (parent.find('a[href*="/artworks/"]').length) return;
        if (
          parent.find(TAG_LINK_SELECTOR).length > 1 ||
          parent.is("nav, ul, [role=tablist]") ||
          ["flex", "inline-flex"].includes(parent.css("display"))
        ) {
          mountStrip(parent, first);
          return;
        }
        first = parent;
        parent = parent.parent();
      }
    }
  };

  const refreshAll = () => {
    $(`.${STRIP_CLASS}`).each((_, strip) => renderStrip($(strip)));
  };

  const removeAll = () => {
    $(`.${STRIP_CLASS}`).remove();
  };

  return {
    refreshAll,
    mountEntries,
    removeAll,
  };
};

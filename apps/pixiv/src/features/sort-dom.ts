import { pageIcon } from "@previewer/core/host/icons";

import { g_loadingImage } from "../constants";
import { IllustSortType } from "../enums";
import Texts, { formatText } from "../i18n";
import playIcon from "../icons/play.svg";
import { markSortedArtworkLink } from "../utils/artwork-link";
import {
  checkIsAiAssisted,
  checkIsAiGenerated,
  checkIsR18,
  checkIsR18G,
  checkIsUgoira,
} from "../utils/illustration";
import { iLog } from "../utils/logger";
import { createSortBookmarkButton } from "./sort-bookmark";
import {
  type DetailedIllustration,
  isGapListSortType,
  isSearchResultSortType,
  isUserProfileSortType,
} from "./sort-pipeline";

export const ARTWORK_LINK_SELECTOR = 'a[href*="/artworks/"]';
const SEARCH_WORKS_CONTENT_SELECTOR = 'div[data-ga4-label="works_content"]';
const EXCLUDED_LIST_ANCESTOR_SELECTOR = "nav, aside, header, footer";

export interface ArtworkListResolution {
  elements: HTMLElement[];
  matchedSelector: string | null;
  usedFallback: boolean;
}

export interface SortProgressController {
  setProgress: (text: string) => void;
  hide: () => void;
  remove: () => void;
}

type ListQueryStrategy = {
  label: string;
  query: (root: ParentNode) => HTMLElement[];
};

const querySearchWorksContent = (root: ParentNode): HTMLElement[] => {
  const containers = Array.from(
    root.querySelectorAll<HTMLElement>(SEARCH_WORKS_CONTENT_SELECTOR)
  );
  const directDivs = containers.flatMap((container) =>
    Array.from(container.children).filter(
      (child): child is HTMLElement => child.tagName === "DIV"
    )
  );
  const lastDiv = directDivs.at(-1);
  return lastDiv ? [lastDiv] : [];
};

const queryArtworkListContainers = (
  root: ParentNode,
  selector: string
): HTMLElement[] => {
  const matched = Array.from(
    root.querySelectorAll<HTMLElement>(selector)
  ).filter(
    (element) =>
      !element.closest(EXCLUDED_LIST_ANCESTOR_SELECTOR) &&
      element.querySelector(ARTWORK_LINK_SELECTOR) !== null
  );
  if (matched.length > 1) {
    const insideMain = matched.filter(
      (element) => element.closest("main") !== null
    );
    if (insideMain.length === 1) return insideMain;
  }
  return matched;
};

const getListQueryStrategies = (type: IllustSortType): ListQueryStrategy[] => {
  if (isSearchResultSortType(type)) {
    return [
      {
        label: `${SEARCH_WORKS_CONTENT_SELECTOR} > div:last-child`,
        query: querySearchWorksContent,
      },
      {
        label: "section ul",
        query: (root) => queryArtworkListContainers(root, "section ul"),
      },
      {
        label: "main ul",
        query: (root) => queryArtworkListContainers(root, "main ul"),
      },
    ];
  }

  if (isUserProfileSortType(type)) {
    return [
      {
        label: ".__top_side_menu_body ul",
        query: (root) =>
          queryArtworkListContainers(root, ".__top_side_menu_body ul"),
      },
      {
        label: "section ul",
        query: (root) => queryArtworkListContainers(root, "section ul"),
      },
      {
        label: "main ul",
        query: (root) => queryArtworkListContainers(root, "main ul"),
      },
    ];
  }

  return [
    {
      label: "section ul",
      query: (root) => queryArtworkListContainers(root, "section ul"),
    },
    {
      label: "main ul",
      query: (root) => queryArtworkListContainers(root, "main ul"),
    },
    {
      label: "ul",
      query: (root) => queryArtworkListContainers(root, "ul"),
    },
  ];
};

/** 按语义与结构优先级降级查找作品列表容器，避免依赖易失效的 hashed class。 */
export function resolveIllustrationsListCandidates(
  type: IllustSortType,
  root: ParentNode = document
): ArtworkListResolution {
  const strategies = getListQueryStrategies(type);
  for (let index = 0; index < strategies.length; index += 1) {
    const strategy = strategies[index];
    const elements = strategy.query(root);
    if (elements.length > 0) {
      return {
        elements,
        matchedSelector: strategy.label,
        usedFallback: index > 0,
      };
    }
  }
  return { elements: [], matchedSelector: null, usedFallback: false };
}

/** 获取作品列表候选节点 */
export function findIllustrationsListDom(type: IllustSortType) {
  return $(resolveIllustrationsListCandidates(type).elements);
}

export function getIllustrationsListDom(type: IllustSortType) {
  const { elements, matchedSelector, usedFallback } =
    resolveIllustrationsListCandidates(type);
  if (!elements.length) {
    throw new Error(Texts.sort_listMissing);
  }
  if (elements.length > 1) {
    throw new Error(formatText(Texts.sort_listAmbiguous, elements.length));
  }
  if (usedFallback && matchedSelector) {
    iLog.w(
      "Primary artwork list selector missed; using fallback selector:",
      IllustSortType[type],
      matchedSelector
    );
  }
  return $(elements);
}

export function createSortProgressController(
  listElement: JQuery<HTMLElement>
): SortProgressController {
  const progressElement = $(document.createElement("div"))
    .attr({
      id: "pp-sort-progress",
    })
    .css({
      width: "100%",
      display: "flex",
      "flex-direction": "column",
      "align-items": "center",
      "justify-content": "center",
      gap: "6px",
    })
    .append(
      $(new Image(96, 96))
        .attr({
          id: "sort-progress__loading",
          src: g_loadingImage,
        })
        .css({
          "border-radius": "50%",
        })
    )
    .prependTo(listElement)
    .hide();

  const progressText = $(document.createElement("div"))
    .attr({
      id: "pp-sort-progress__text",
    })
    .css({
      "text-align": "center",
      "font-size": "16px",
      "font-weight": "bold",
      color: "initial",
    })
    .appendTo(progressElement);

  return {
    setProgress(text: string) {
      progressText.text(text);
      progressElement.show();
    },
    hide() {
      progressText.text("");
      progressElement.hide();
    },
    remove() {
      progressElement.remove();
    },
  };
}

const getBookmarkBadgeBackground = (bookmarkUserTotal: number) => {
  if (bookmarkUserTotal > 50000) return "rgb(159, 18, 57)";
  if (bookmarkUserTotal > 10000) return "rgb(220, 38, 38)";
  if (bookmarkUserTotal > 5000) return "rgb(29, 78, 216)";
  if (bookmarkUserTotal > 1000) return "rgb(21, 128, 61)";
  return "rgb(71, 85, 105)";
};

export function renderSortedIllustrations({
  listElement,
  type,
  illustrations,
  linkBlank,
  signal,
}: {
  listElement: JQuery<HTMLElement>;
  type: IllustSortType | undefined;
  illustrations: readonly DetailedIllustration[];
  linkBlank: boolean;
  signal: AbortSignal;
}) {
  const fragment = document.createDocumentFragment();
  for (const {
    aiType,
    alt,
    bookmarkData,
    bookmarkCountUnknown,
    bookmarkUserTotal,
    id,
    illustType,
    pageCount,
    profileImageUrl,
    tags,
    title,
    url,
    userId,
    userName,
  } of illustrations) {
    const isR18 = checkIsR18(tags);
    const isR18G = checkIsR18G(tags);
    const isUgoira = checkIsUgoira(illustType);
    const isAi = checkIsAiGenerated(aiType);
    const isAiAssisted = checkIsAiAssisted(tags);

    const listItem = document.createElement("li");
    listItem.className = "col-span-2";

    const container = document.createElement("div");
    container.style = "width: 184px;";

    const illustrationAnchor = document.createElement("a");
    illustrationAnchor.setAttribute("data-gtm-value", id);
    illustrationAnchor.setAttribute("data-gtm-user-id", userId);
    illustrationAnchor.href = `/artworks/${id}`;
    const illustrationTitle =
      illustrationAnchor.cloneNode() as HTMLAnchorElement;
    markSortedArtworkLink(illustrationAnchor, linkBlank);
    markSortedArtworkLink(illustrationTitle, linkBlank);
    illustrationAnchor.style =
      "display: block; position: relative; width: 184px;";

    const illustrationImageWrapper = document.createElement("div");
    illustrationImageWrapper.style =
      "position: relative; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center;";

    const illustrationImage = document.createElement("img");
    illustrationImage.src = url;
    illustrationImage.alt = alt;
    illustrationImage.style =
      "object-fit: cover; object-position: center center; width: 100%; height: 100%; border-radius: 4px; background-color: rgb(31, 31, 31);";

    const ugoiraSvg = document.createElement("div");
    ugoiraSvg.style = "position: absolute;";
    ugoiraSvg.innerHTML = playIcon;

    const illustrationMeta = document.createElement("div");
    illustrationMeta.style =
      "position: absolute; top: 0px; left: 0px; right: 0px; display: flex; align-items: flex-start; padding: 4px 4px 0; pointer-events: none; font-size: 10px;";
    illustrationMeta.innerHTML = `
          ${
            isR18G
              ? '<div style="padding: 0px 4px; border-radius: 4px; color: rgb(245, 245, 245); background: rgb(255, 64, 96); font-weight: bold; line-height: 16px; user-select: none;">R-18G</div>'
              : isR18
                ? '<div style="padding: 0px 4px; border-radius: 4px; color: rgb(245, 245, 245); background: rgb(255, 64, 96); font-weight: bold; line-height: 16px; user-select: none;">R-18</div>'
                : ""
          }
          ${
            isAi
              ? `<div style="padding: 0px 4px; border-radius: 4px; color: rgb(245, 245, 245); background: rgb(162, 28, 175); font-weight: bold; line-height: 16px; user-select: none;">${Texts.artwork_aiGenerated}</div>`
              : isAiAssisted
                ? `<div style="padding: 0px 4px; border-radius: 4px; color: rgb(245, 245, 245); background: rgb(109, 40, 217); font-weight: bold; line-height: 16px; user-select: none;">${Texts.artwork_aiAssisted}</div>`
                : ""
          }
          ${
            pageCount > 1
              ? `
                <div style="margin-left: auto;">
                  <div style="display: flex; justify-content: center; align-items: center; height: 20px; min-width: 20px; color: rgb(245, 245, 245); font-weight: bold; padding: 0px 6px; background: rgba(0, 0, 0, 0.32); border-radius: 10px; line-height: 10px;">
                    ${pageIcon}
                    <span>${pageCount}</span>
                  </div>
                </div>`
              : ""
          }
        `;

    const bookmarkCount = document.createElement("span");
    bookmarkCount.style = `position: absolute; bottom: 4px; left: 4px; padding: 0 4px; border-radius: 4px; color: rgb(245, 245, 245); background: ${getBookmarkBadgeBackground(bookmarkUserTotal)}; font-size: 12px; font-weight: bold; line-height: 16px; pointer-events: none; user-select: none;`;
    let visibleBookmarkCount = bookmarkUserTotal;
    bookmarkCount.textContent = bookmarkCountUnknown
      ? "❤ ?"
      : `❤ ${visibleBookmarkCount}`;
    const bookmarkButton = createSortBookmarkButton(
      id,
      bookmarkData?.id,
      (bookmarked) => {
        visibleBookmarkCount = Math.max(
          0,
          visibleBookmarkCount + (bookmarked ? 1 : -1)
        );
        bookmarkCount.textContent = `❤ ${visibleBookmarkCount}`;
      },
      signal
    );

    illustrationTitle.textContent = title;
    illustrationTitle.style =
      "display: block; margin-top: 4px; max-width: 100%; overflow: hidden; text-decoration: none; text-overflow: ellipsis; white-space: nowrap; line-height: 22px; font-size: 14px; font-weight: bold; color: rgb(245, 245, 245); transition: color 0.2s;";

    const illustrationAuthor = document.createElement("a");
    illustrationAuthor.setAttribute("data-gtm-value", userId);
    illustrationAuthor.href = `/users/${userId}`;
    illustrationAuthor.target = "_blank";
    illustrationAuthor.rel = "external";
    illustrationAuthor.style =
      "display: flex; align-items: center; margin-top: 4px;";
    const avatar = document.createElement("img");
    avatar.src = profileImageUrl;
    avatar.alt = userName;
    avatar.style.cssText =
      "object-fit: cover; object-position: center top; width: 24px; height: 24px; border-radius: 50%; margin-right: 4px;";
    const authorName = document.createElement("span");
    authorName.textContent = userName;
    authorName.style.cssText =
      "min-width: 0px; line-height: 22px; font-size: 14px; color: rgb(214, 214, 214); text-decoration: none; text-overflow: ellipsis; white-space: nowrap; overflow: hidden;";
    illustrationAuthor.append(avatar, authorName);

    illustrationImageWrapper.appendChild(illustrationImage);
    if (isUgoira) illustrationImageWrapper.appendChild(ugoiraSvg);
    illustrationAnchor.appendChild(illustrationImageWrapper);
    illustrationAnchor.appendChild(illustrationMeta);
    illustrationAnchor.appendChild(bookmarkCount);
    const thumbnail = document.createElement("div");
    thumbnail.style.position = "relative";
    thumbnail.append(illustrationAnchor, bookmarkButton[0]);
    container.append(thumbnail, illustrationTitle, illustrationAuthor);
    listItem.appendChild(container);
    fragment.appendChild(listItem);
  }

  if (type !== undefined && isGapListSortType(type)) {
    listElement.css({
      gap: "24px",
    });
  }

  listElement.children().remove();
  listElement.append(fragment);
}

type Messages = Record<string, string>;
const messages: Record<string, Messages> = {
  en: {
    settings: "Settings",
    general: "General",
    preview: "Preview",
    advanced: "Advanced settings",
    language: "Language",
    auto: "Use page language",
    enablePreview: "Enable previews",
    hoverDelay: "Hover delay",
    holdDelay: "Long-press duration",
    overlayDelay: "Loading overlay delay",
    downloadNoticeMs: "Download message duration",
    favorite: "Favorite",
    showFavoriteCount: "Show favorite count",
    hideFavorited: "Hide favorites",
    downloads: "Downloads",
    download: "Download original",
    previous: "Previous image",
    next: "Next image",
    close: "Close",
    save: "Save",
    restore: "Restore default",
    restoreAll: "Restore all defaults",
    undo: "Undo edit",
    invalid: "Enter a value within the permitted range.",
    saveFailed: "Settings could not be saved.",
    loading: "Loading…",
    downloaded: "Saved",
    downloading: "Downloading",
    failed: "Failed",
    interrupted: "Interrupted",
    cancelled: "Cancelled",
    timeout: "Timed out",
    completed: "Completed",
    retryable: "Needs attention",
    cancel: "Cancel",
    retry: "Retry",
    remove: "Remove",
    clearCompleted: "Clear completed",
    retryAll: "Retry all",
    clearRetryable: "Dismiss all",
    noDownloads: "No downloads yet",
  },
  "zh-CN": {
    settings: "设置",
    general: "常规",
    preview: "预览",
    advanced: "高级设置",
    language: "语言",
    auto: "跟随页面语言",
    enablePreview: "启用预览",
    hoverDelay: "悬停延迟",
    holdDelay: "长按时长",
    overlayDelay: "加载遮罩延迟",
    downloadNoticeMs: "下载提示时长",
    favorite: "收藏",
    showFavoriteCount: "显示收藏数",
    hideFavorited: "过滤已收藏",
    downloads: "下载管理",
    download: "下载原图",
    previous: "上一张",
    next: "下一张",
    close: "关闭",
    save: "保存",
    restore: "恢复默认",
    restoreAll: "全部恢复默认",
    undo: "撤销修改",
    invalid: "请输入有效范围内的值。",
    saveFailed: "设置保存失败。",
    loading: "正在加载…",
    downloaded: "已保存",
    downloading: "下载中",
    failed: "失败",
    interrupted: "中断",
    cancelled: "已取消",
    timeout: "下载超时",
    completed: "已完成",
    retryable: "待处理",
    cancel: "取消",
    retry: "重试",
    remove: "移除",
    clearCompleted: "清除已完成",
    retryAll: "全部重试",
    clearRetryable: "忽略待重试项",
    noDownloads: "暂无下载。",
  },
};

export function resolveLanguage(
  choice: string,
  page: string,
  supported = Object.keys(messages)
) {
  const requested = (choice === "auto" ? page : choice).toLowerCase();
  const primary = requested.split("-")[0];
  return (
    supported.find((language) => language.toLowerCase() === requested) ??
    supported.find(
      (language) => language.toLowerCase().split("-")[0] === primary
    ) ??
    "en"
  );
}

export function createI18n(
  initial: string,
  overrides: Record<string, Messages> = {},
  getPageLanguage = () => document.documentElement.lang
) {
  let choice = initial;
  const supported = [
    ...new Set([...Object.keys(messages), ...Object.keys(overrides)]),
  ];
  let locale = resolveLanguage(choice, getPageLanguage(), supported);
  const listeners = new Set<() => void>();

  function refresh() {
    const next = resolveLanguage(choice, getPageLanguage(), supported);
    if (next === locale) return;
    locale = next;
    for (const listener of listeners) listener();
  }

  return {
    t(key: string) {
      return (
        overrides[locale]?.[key] ??
        messages[locale]?.[key] ??
        overrides.en?.[key] ??
        messages.en[key] ??
        key
      );
    },
    get locale() {
      return locale;
    },
    setLanguage(next: string) {
      choice = next;
      refresh();
    },
    refresh,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type I18n = ReturnType<typeof createI18n>;

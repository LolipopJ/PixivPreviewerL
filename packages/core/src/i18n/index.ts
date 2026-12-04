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
    overlayDelay: "Page loading bar delay",
    downloadNoticeMs: "Download message duration",
    favorite: "Favorite",
    showFavoriteCount: "Show favorite count",
    tags: "Tags",
    hideFavorited: "Hide favorites",
    downloads: "Downloads",
    download: "Download original",
    backToTop: "Back to top",
    previous: "Previous image",
    next: "Next image",
    close: "Close",
    save: "Save",
    saved: "Settings saved.",
    restore: "Restore default",
    restoreAll: "Restore all defaults",
    undo: "Undo edit",
    unlimited: "Unlimited",
    invalid: "Enter a value within the permitted range.",
    errRequired: "Enter a value.",
    errNumber: "Enter a valid, finite number.",
    errInteger: "Enter a whole number.",
    errPositive: "Must be greater than 0.",
    errNonNegative: "Must be 0 or greater.",
    errMin: "Must be at least %1.",
    errMax: "Must be at most %1.",
    errOption: "Choose a valid option.",
    saveFailed: "Settings could not be saved.",
    loading: "Loading…",
    downloaded: "Saved",
    downloading: "Downloading",
    downloadingHere: "Downloading %1",
    downloadingElsewhere: "Downloading in another tab %1",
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
    restoreField: "Restore default for %1",
    undoField: "Undo changes to %1",
    confirmDiscard: "You have unsaved changes. Close and discard them?",
    validationFailed: "Check the value for %1 (%2)",
    closeDownloads: "Close download history",
    clearCompletedHelp: "Clear completed download records",
    retryFailed: "Retry all failed downloads",
    moreActions: "More actions",
    clearRetryableHelp: "Dismiss all pending retry records",
    downloadList: "Image downloads",
    downloadSummary: "%1 downloading · %2 completed · %3 awaiting retry",
    downloadProgress: "Download progress for %1",
    abortDownload: "Stop downloading %1",
    retryDownload: "Retry downloading %1",
    removeDownload: "Remove the record for %1",
    downloadFailed: "Download failed: %1",
    downloadNetworkError: "Network error",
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
    overlayDelay: "翻页加载进度条延迟",
    downloadNoticeMs: "下载提示时长",
    favorite: "收藏",
    showFavoriteCount: "显示收藏数",
    tags: "标签",
    hideFavorited: "过滤已收藏",
    downloads: "下载管理",
    download: "原图",
    backToTop: "回到顶部",
    previous: "上一张",
    next: "下一张",
    close: "关闭",
    save: "保存",
    saved: "设置已保存。",
    restore: "恢复默认",
    restoreAll: "全部恢复默认",
    undo: "撤销修改",
    unlimited: "不限",
    invalid: "请输入有效范围内的值。",
    errRequired: "请输入数值，不能为空。",
    errNumber: "请输入有效的有限数值。",
    errInteger: "必须为整数。",
    errPositive: "必须大于 0。",
    errNonNegative: "不能小于 0。",
    errMin: "不能小于 %1。",
    errMax: "不能大于 %1。",
    errOption: "请选择有效的选项。",
    saveFailed: "设置保存失败。",
    loading: "正在加载…",
    downloaded: "已保存",
    downloading: "下载中",
    downloadingHere: "下载中 %1",
    downloadingElsewhere: "其他标签页下载中 %1",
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
    restoreField: "将%1恢复默认",
    undoField: "撤销对%1的修改",
    confirmDiscard: "有未保存的修改。关闭并放弃这些修改吗？",
    validationFailed: "请检查%1的值（%2）",
    closeDownloads: "关闭下载记录",
    clearCompletedHelp: "清除已完成的下载记录",
    retryFailed: "重试所有失败的下载",
    moreActions: "更多操作",
    clearRetryableHelp: "忽略所有待重试的记录",
    downloadList: "图片下载列表",
    downloadSummary: "%1 项下载中 · %2 项已完成 · %3 项待重试",
    downloadProgress: "%1 的下载进度",
    abortDownload: "停止下载 %1",
    retryDownload: "重试下载 %1",
    removeDownload: "移除 %1 的记录",
    downloadFailed: "下载失败：%1",
    downloadNetworkError: "网络错误",
  },
};

export function resolveLanguage(
  choice: string,
  page: string,
  supported = Object.keys(messages)
) {
  const requested = (choice === "auto" ? page : choice)
    .trim()
    .toLowerCase()
    .replace(/_/g, "-");
  if (!requested) return "en";

  const parts = requested.split("-");
  const primary = parts[0];
  if (primary === "zh") {
    const isTraditional =
      parts.includes("hant") ||
      (!parts.includes("hans") &&
        parts.some((part) => part === "tw" || part === "hk" || part === "mo"));
    const preferred = isTraditional ? "zh-tw" : "zh-cn";
    const chineseMatch = supported.find(
      (language) => language.toLowerCase() === preferred
    );
    if (chineseMatch) return chineseMatch;
  }

  return (
    supported.find((language) => language.toLowerCase() === requested) ??
    supported.find(
      (language) => language.toLowerCase().split("-")[0] === primary
    ) ??
    "en"
  );
}

export function formatMessage(message: string, ...values: (string | number)[]) {
  return message.replace(/%(\d+)/g, (placeholder: string, index: string) =>
    String(values[Number(index) - 1] ?? placeholder)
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

  function translate(key: string) {
    return (
      overrides[locale]?.[key] ??
      messages[locale]?.[key] ??
      overrides.en?.[key] ??
      messages.en[key] ??
      key
    );
  }

  return {
    t: translate,
    format(key: string, ...values: (string | number)[]) {
      return formatMessage(translate(key), ...values);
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

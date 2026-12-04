import de from "#i18n-messages/de";
import en from "#i18n-messages/en";
import fr from "#i18n-messages/fr";
import ja from "#i18n-messages/ja";
import ko from "#i18n-messages/ko";
import ru from "#i18n-messages/ru";
import zhCn from "#i18n-messages/zh-cn";
import zhTw from "#i18n-messages/zh-tw";

export type Messages = Record<string, string>;

export type Locale =
  "de" | "en" | "fr" | "ja" | "ko" | "ru" | "zh-CN" | "zh-TW";

export const messages: Record<string, Messages> & Record<Locale, Messages> = {
  de,
  en,
  fr,
  ja,
  ko,
  ru,
  "zh-CN": zhCn,
  "zh-TW": zhTw,
};

export const languageOptions: readonly {
  value: Locale | "auto";
  label: string;
}[] = [
  { value: "auto", label: "auto" },
  { value: "zh-CN", label: "简体中文" },
  { value: "zh-TW", label: "繁體中文" },
  { value: "en", label: "English" },
  { value: "ja", label: "日本語" },
  { value: "ko", label: "한국어" },
  { value: "ru", label: "Русский" },
  { value: "de", label: "Deutsch" },
  { value: "fr", label: "Français" },
];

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

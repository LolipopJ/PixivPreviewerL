import type { Locale, Messages } from "@previewer/core/i18n";

import de from "./de";
import en from "./en";
import fr from "./fr";
import ja from "./ja";
import ko from "./ko";
import ru from "./ru";
import zhCn from "./zh-cn";
import zhTw from "./zh-tw";

export const messages: Record<Locale, Messages> = {
  de,
  en,
  fr,
  ja,
  ko,
  ru,
  "zh-CN": zhCn,
  "zh-TW": zhTw,
};

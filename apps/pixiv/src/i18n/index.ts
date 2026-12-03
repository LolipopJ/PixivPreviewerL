import { formatMessage } from "@previewer/core/i18n";

import { pixivI18n, setLocale } from "../adapters/i18n";
import type { Messages } from "./zh";

export type TextKey = keyof Messages;

const Texts = new Proxy({} as Messages, {
  get(_target, prop) {
    if (typeof prop !== "string") return undefined;
    return pixivI18n.t(prop);
  },
});

export const formatText = formatMessage;

export { pixivI18n, setLocale };
export default Texts;

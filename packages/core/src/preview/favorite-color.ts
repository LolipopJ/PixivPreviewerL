import type { ColorTier, ColorTiersValue } from "@previewer/core/settings";

export type FavoriteColorTier = ColorTier;
export type FavoriteColorConfig = ColorTiersValue;

/** 收藏数徽章默认四档阈值与五档背景色（含高于所有阈值时的颜色）。 */
export const DEFAULT_FAVORITE_COLOR_CONFIG: FavoriteColorConfig = Object.freeze(
  {
    tiers: Object.freeze([
      Object.freeze({ max: 1000, color: "#475569" }),
      Object.freeze({ max: 5000, color: "#15803d" }),
      Object.freeze({ max: 10000, color: "#1d4ed8" }),
      Object.freeze({ max: 50000, color: "#dc2626" }),
    ]),
    overflowColor: "#9f1239",
  }
);

export function getFavoriteBadgeColor(
  count: number,
  config: FavoriteColorConfig = DEFAULT_FAVORITE_COLOR_CONFIG
): string {
  for (const tier of config.tiers) {
    if (count <= tier.max) return tier.color;
  }
  return config.overflowColor;
}

// @ts-check

import eslint from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import eslintPluginPrettierRecommended from "eslint-plugin-prettier/recommended";
import simpleImportSort from "eslint-plugin-simple-import-sort";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
  globalIgnores(["**/dist/", "**/node_modules/"]),
  eslint.configs.recommended,
  tseslint.configs.recommended,
  {
    plugins: {
      "simple-import-sort": simpleImportSort,
    },
    rules: {
      "no-unused-vars": "off",
      "@typescript-eslint/no-unused-vars": "warn",
      "no-undef": "off",
      "simple-import-sort/imports": "error",
      "simple-import-sort/exports": "error",
    },
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
  },
  {
    files: ["apps/pixiv/**"],
    languageOptions: { globals: globals.jquery },
  },
  {
    files: ["packages/**/*.{ts,mjs}", "apps/**/*.{ts,mjs}"],
    ignores: ["apps/pixiv/**"],
    rules: {
      "no-restricted-globals": ["error", "$", "jQuery"],
      "no-restricted-imports": ["error", "jquery", "@types/jquery"],
      "@typescript-eslint/no-restricted-types": [
        "error",
        { types: { JQuery: true, JQueryStatic: true } },
      ],
    },
  },
  eslintPluginPrettierRecommended
);

// @ts-check

import eslint from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import eslintConfigPrettier from "eslint-config-prettier/flat";
import simpleImportSort from "eslint-plugin-simple-import-sort";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
  globalIgnores(["**/dist/"]),
  eslint.configs.recommended,
  {
    files: ["**/*.{ts,cts,mts}"],
    extends: [tseslint.configs.recommended],
    rules: {
      "@typescript-eslint/no-import-type-side-effects": "error",
    },
  },
  {
    files: [
      "**/*.{js,mjs}",
      "apps/*/tsdown.config.ts",
      "apps/*/scripts/**/*.ts",
    ],
    languageOptions: { globals: globals.nodeBuiltin },
  },
  {
    files: ["**/*.cjs"],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["{apps,packages}/*/src/**/*.{ts,cts,mts}"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["apps/pixiv/src/**/*.{ts,cts,mts}"],
    languageOptions: { globals: globals.jquery },
  },
  {
    plugins: {
      "simple-import-sort": simpleImportSort,
    },
    rules: {
      "simple-import-sort/imports": "error",
      "simple-import-sort/exports": "error",
    },
  },
  {
    files: ["{apps,packages}/**/*.{js,cjs,mjs,ts,cts,mts}"],
    ignores: ["apps/pixiv/**"],
    rules: {
      "no-restricted-globals": ["error", "$", "jQuery"],
      "no-restricted-imports": ["error", "jquery", "@types/jquery"],
    },
  },
  {
    files: ["{apps,packages}/**/*.{ts,cts,mts}"],
    ignores: ["apps/pixiv/**"],
    rules: {
      "@typescript-eslint/no-restricted-types": [
        "error",
        { types: { JQuery: true, JQueryStatic: true } },
      ],
    },
  },
  eslintConfigPrettier
);

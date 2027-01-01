import js from "@eslint/js";
import globals from "globals";
import hooks from "eslint-plugin-react-hooks";
import ts from "./tooling/lint/index.mjs";

export default [
  {
    ignores: [
      "**/node_modules/**",
      "dist/**",
      ".wrangler/**",
      ".taste-skill/**",
      "coverage/**",
      "test-results/**",
    ],
  },
  {
    files: ["**/*.mjs"],
    languageOptions: { globals: { ...globals.node } },
    rules: js.configs.recommended.rules,
  },
  { files: ["tests/*.mjs"], languageOptions: { globals: globals.browser } },
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      parser: ts.parser,
      parserOptions: {
        project: "./tsconfig.json",
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: { "@typescript-eslint": ts.plugin, "react-hooks": hooks },
    rules: {
      ...ts.configs.recommended.at(-1).rules,
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/no-misused-promises": [
        "error",
        { checksVoidReturn: { attributes: false } },
      ],
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
      "no-debugger": "error",
      "no-constant-condition": "error",
      "no-fallthrough": "error",
    },
  },
];

import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["node_modules", "example/dist", "example/dev-dist", "example/node_modules"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks, "react-refresh": reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
    },
  },
  // the device shelf (lib/shelf.ts) keeps things in this browser only: it may never reach the network, nor anything
  // that syncs to the account. scripts/check.sh greps it too, and the example's check counts its requests.
  {
    files: ["src/lib/shelf.ts"],
    rules: {
      "no-restricted-syntax": ["error",
        { selector: "CallExpression[callee.name=/^(fetch|sendBeacon)$/]", message: "The device shelf never reaches the network." },
        { selector: "CallExpression[callee.property.name=/^(fetch|sendBeacon)$/]", message: "The device shelf never reaches the network." },
        { selector: "NewExpression[callee.name=/^(XMLHttpRequest|WebSocket|EventSource)$/]", message: "The device shelf never reaches the network." },
      ],
      "no-restricted-imports": ["error", {
        paths: [{ name: "./account", allowImportNames: ["useAccount"], message: "The shelf reads only who is signed in from the account." }],
        patterns: [{ group: ["./files", "./prefs", "./push", "**/lib/files", "**/lib/prefs", "**/lib/push"], message: "The shelf never syncs: nothing from files, prefs or push." }],
      }],
    },
  },
  // the widgets: plain JavaScript for the browser
  { extends: [js.configs.recommended], files: ["src/widgets/**/*.js"], languageOptions: { globals: globals.browser } },
  { extends: [js.configs.recommended], files: ["*.config.js"], languageOptions: { globals: globals.node } },
);

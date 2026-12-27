// What the starter's front page shows: what to change in a new app, and the file it is in. A page file reads a module
// of src/data/ by its name and its export (src/pages/home.page.yaml). Yours holds the app's own data, never made-up rows.
export const START = [
  { k: "This page", v: "src/pages/home.page.yaml" },
  { k: "Its rows", v: "src/data/start.ts" },
  { k: "Who the app is", v: "src/app.config.ts" },
  { k: "The words, translated", v: "src/copy/es.json, src/copy/ja.json" },
  { k: "After a change", v: "bun run gen, then bun run check" },
];

export const START_ES = [
  { k: "Esta página", v: "src/pages/home.page.yaml" },
  { k: "Sus filas", v: "src/data/start.ts" },
  { k: "Quién es la app", v: "src/app.config.ts" },
  { k: "Las palabras, traducidas", v: "src/copy/es.json, src/copy/ja.json" },
  { k: "Después de un cambio", v: "bun run gen y luego bun run check" },
];

export const START_JA = [
  { k: "このページ", v: "src/pages/home.page.yaml" },
  { k: "この表の行", v: "src/data/start.ts" },
  { k: "アプリの基本情報", v: "src/app.config.ts" },
  { k: "翻訳した言葉", v: "src/copy/es.json, src/copy/ja.json" },
  { k: "変更したあと", v: "bun run gen、次に bun run check" },
];

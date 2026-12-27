// Hands the app's configuration to the kit. main.tsx imports this file first, so defineApp() has
// run before any kit module reads its config.
import { defineApp } from "@tinymachines/kit/app";
import { APP } from "./app.config";
// A page whose path has a parameter ("/things/:id") is described from its entry in the page table, its title with the
// parameter's value in it (the app language v0, docs/app-language.md). That needs nothing here: until then the config
// was wrapped, defineApp(withPageHeads(APP)), and an app that forgot showed "Not here".
defineApp(APP);

# TinyKit

A small kit for static web apps, made to be used by a person or an agent. A page is one YAML file of plain data. The app
installs on a phone, works offline, takes a theme, and is checked in a real browser before you publish it. The build is a
folder of files any static host can serve.

```bash
git clone https://github.com/tinymachines/tinykit-open.git kit
kit/scripts/new-app.sh myapp "$PWD/myapp"
cd myapp && bun run dev
```

You need [bun](https://bun.sh), git, python3, and Chrome for the check. Linux; a Mac should work and has not been tried.

- **Start here:** [docs/first-run.md](docs/first-run.md), from nothing to a built and checked app.
- **Write a page:** [the primer](docs/app-language-primer.md), then [the whole reference](docs/app-language.md).
- **Pick a widget:** `bunx kit pick <shape>` in an app's folder; `bunx kit pick --list` names the shapes.
- **For an agent:** [skills/kit-app.md](skills/kit-app.md).

## Not here

Sign-in, an API of the app's own, and hosting. They need a server, and this copy has none. Some comments in the code
still speak of an account or a server: nothing here calls one.

## Working on the kit

`scripts/check.sh` is the kit's own check: types, lint, tests, then an app made and opened in Chrome
(`CHROME=/path/to/chrome` if it is not `/usr/bin/google-chrome`).

## Licence

Apache 2.0: [LICENSE](LICENSE). What the kit carries from others is in [NOTICE](NOTICE).

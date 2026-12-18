# Contributing to Plotpoint

Thanks for helping. Plotpoint draws charts as images with no browser involved. Changes that keep it fast and dependency-light are the easiest to accept.

## Before you start

- **Bugs:** open an issue with the "Something's broken" form. Say what you did, what you expected and what you saw.
- **Ideas:** open an issue with the "Idea" form before writing code, so we can agree on the shape first.
- **Small fixes** (typos, docs, a clear bug) can go straight to a pull request.

## Working on the code

You need [Node.js](https://nodejs.org) 22 or newer. SVG charts need nothing installed. PNG images use one optional package, `@resvg/resvg-js`, which `npm install` adds.

```bash
npm install     # optional: only needed for PNG images
npm run dev     # the API at http://localhost:8080
npm test        # run the tests
```

How it fits together:

| Path | What it does |
| --- | --- |
| `src/spec.js` | Reads a chart request (URL or JSON), checks it and fills in defaults. |
| `src/scale.js` | Axis maths: nice ticks, number formats, ranges. |
| `src/render.js` | Draws each chart type as SVG. |
| `src/png.js` | Turns SVG into PNG with resvg, if installed. |
| `src/sign.js` | Signed links for private charts. |
| `src/handler.js` | The HTTP endpoints, caching and errors, plus the small adapter for Node's own server. |
| `server.mjs` | Runs Plotpoint as a normal Node server (also used by the Docker image). |
| `api/`, `vercel.json` | The same handler for Vercel. |
| `Dockerfile`, `render.yaml` | Running Plotpoint with Docker and on Render. |
| `fonts/` | The fonts used to draw text in PNG images. |
| `scripts/` | `site.mjs` builds the playground into `dist/`; `sign.mjs` signs a link. |
| `site/` | The chart maker published on GitHub Pages. It draws charts in the browser with the same code. |
| `test/` | Tests using Node's built-in test runner. |

## Guidelines

- **SVG needs no dependencies.** Only PNG may use `@resvg/resvg-js`, and it must stay optional.
- **Every value is escaped** before it goes into SVG. Add a test when you touch labels or titles.
- **New chart types** need a test and an example in `docs/examples.md`.
- **Plain language.** Messages and docs are read by people who aren't developers. Say what to do, not what went wrong inside.
- Add or update tests with your change, and run `npm test` before opening a pull request.

## Pull requests

Keep each one to a single change, describe what someone would see before and after, and add a screenshot for anything visual.

By contributing, you agree that your contribution is licensed under the [GNU Affero General Public Licence, version 3](LICENSE).

## Be kind

Assume good intent, keep feedback about the work, and help newcomers. Harassment of any kind isn't welcome here.

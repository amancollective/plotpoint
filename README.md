<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/plotpoint-logo-on-dark.svg">
    <img src="assets/brand/plotpoint-logo.svg" alt="Plotpoint" width="300">
  </picture>
</p>

<p align="center"><b>Charts as images, from one request.</b><br>Write a link, get a chart. Put line, bar, area and pie charts in emails, docs, chat and anywhere else a picture goes.</p>

<p align="center">
  <a href="https://amancollective.github.io/plotpoint/"><b>Try the chart maker</b></a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#host-your-own">Host your own</a> ·
  <a href="docs/examples.md">All settings</a>
</p>

<p align="center"><img src="docs/images/line.png" alt="A line chart of monthly visitors and sign-ups, drawn by Plotpoint" width="600"></p>

## What it does

Emails, newsletters, Slack messages, Notion pages and GitHub READMEs can't run chart code, but they can all show a picture. Plotpoint is a small server that turns a link into a chart picture:

```
https://your-plotpoint.example.com/chart?type=bar&labels=Mon,Tue,Wed,Thu,Fri&data=12,19,7,15,9
```

- **Seven chart types:** line, area, bar, sideways bar, pie, donut and sparkline, with several series, stacking and smooth lines.
- **SVG or PNG.** SVG is sharp at any size. PNG works everywhere, including email.
- **Looks good with no effort.** Clean type, a colour-blind-friendly palette, light and dark looks, and labels that make room for each other.
- **A chart maker** to build a chart, see it change as you type, and copy the link or the code for an email or web page.
- **Private when you need it.** Turn on signed links so only you can make charts on your server.
- **Fast and cheap to run.** No browser runs behind the scenes, and charts are cached, so it runs happily on a free hosting plan.
- **Plain error pictures.** If a link has a mistake, the picture says what's wrong instead of showing a broken image.

<p align="center">
  <img src="docs/images/bar.png" alt="A bar chart of tickets opened and closed this week" width="400">
  <img src="docs/images/donut.png" alt="A dark donut chart of a project budget" width="400">
</p>

## How it works

1. Open the **[chart maker](https://amancollective.github.io/plotpoint/)**, pick an example and change it to your own numbers.
2. Once you [host your own Plotpoint](#host-your-own), put its address in **Your Plotpoint address**.
3. Copy the link, or the ready-made code **For a web page or email** or **For Markdown**, and paste it where you want the chart.

You can also write the link by hand. Every chart is `/chart` on your server, with the settings after a `?`:

| Setting | What it does | Example |
| --- | --- | --- |
| `type` | `line`, `area`, `bar`, `hbar` (sideways bar), `pie`, `donut` or `sparkline` | `type=bar` |
| `data` | The numbers. Separate series with `\|` and leave a value empty for a gap. | `data=12,19,7\|4,6,3` |
| `labels` | Names along the bottom, or of each slice | `labels=Mon,Tue,Wed` |
| `names` | Each series' name, for the key | `names=Opened\|Closed` |
| `title`, `subtitle` | Text above the chart | `title=Tickets` |
| `width`, `height` | Size in pixels | `width=800&height=400` |
| `format` | `svg` (the default) or `png`. Use `png` for email. | `format=png` |
| `theme` | `light` or `dark` | `theme=dark` |
| `colors` | Hex colours, in order | `colors=2F6BFF,FF4D6D` |

There are more settings for stacking, number formats, a fixed scale and backgrounds. [All settings](docs/examples.md) lists them, with an example of every chart type.

**In an email**, use PNG and set the size, so the email looks right before the image loads:

```html
<img src="https://your-plotpoint.example.com/chart?type=bar&labels=Mon,Tue,Wed&data=12,19,7&format=png" width="600" height="320" alt="Tickets this week">
```

**From code**, send the settings as JSON:

```bash
curl -X POST https://your-plotpoint.example.com/chart \
  -H "Content-Type: application/json" \
  -d '{"type": "line", "labels": ["Jan", "Feb", "Mar"], "series": [{"name": "Sales", "data": [120, 190, 170]}], "format": "png"}' \
  -o chart.png
```

## Host your own

Plotpoint is a small Node.js server with no database. Pick whichever way suits you.

### Render, in a few clicks

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/amancollective/plotpoint)

1. Press the button and sign in to Render (a free account is fine).
2. Press **Apply** or **Deploy**. After a few minutes Render shows your server's address, like `https://plotpoint-abcd.onrender.com`.
3. Open that address followed by `/health`. If you see `"ok":true`, it's working. Put the address into the chart maker.

Render's free plan goes to sleep when nobody uses it for a while, so the first chart after a quiet spell can take up to a minute. A paid plan keeps it awake.

### Docker

```bash
docker build -t plotpoint https://github.com/amancollective/plotpoint.git
docker run -p 8080:8080 plotpoint
```

Then open http://localhost:8080. Any service that runs Docker images, like Fly.io, Railway or your own server, can run it the same way.

### Vercel

Import this repository in Vercel and deploy with the default settings. `vercel.json` sets up the chart address and the chart maker.

### On your own computer

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/amancollective/plotpoint.git
cd plotpoint
npm install
npm start
```

Open http://localhost:8080 for the chart maker, already pointed at your computer. `npm install` adds the one optional package that makes PNG images. Without it, SVG still works.

## Settings for your server

Set these as environment variables in Render, Docker or Vercel. All are optional.

| Variable | What it does |
| --- | --- |
| `PLOTPOINT_SECRET` | Turns on signed links: only links signed with this secret make charts. Use a long random phrase. |
| `PLOTPOINT_CACHE_SECONDS` | How long browsers and email apps may keep a chart. The default is a day (`86400`). |
| `PLOTPOINT_ALLOW_ORIGIN` | Which websites may load charts with JavaScript. The default `*` allows any. |
| `PORT` | The port to listen on. The default is `8080`; hosting services set it for you. |

### Signed links

Without a secret, anyone who knows your server's address can use it to draw charts. That's usually fine, since charts are cheap to draw. To keep it to yourself, set `PLOTPOINT_SECRET`. Each link then needs a `sig` at the end, which you add like this:

```bash
PLOTPOINT_SECRET=your-secret npm run sign -- "https://your-plotpoint.example.com/chart?type=bar&data=1,2,3"
```

From your own code, use `signUrl` from [`src/sign.js`](src/sign.js), or make an HMAC-SHA256 of the sorted settings (see that file; it's short). JSON requests send the secret in an `Authorization: Bearer your-secret` header instead.

## Questions

**Does it work in Gmail and Outlook?** Yes, with `format=png`. Email apps don't show SVG.

**Can I use my brand's colours and font?** Colours, yes, with `colors`. The font is Figtree, included with Plotpoint. To use another, change `FONT` in [`src/render.js`](src/render.js), put the font files in `fonts/` and list them in [`src/png.js`](src/png.js).

**How many points can a chart have?** Up to 1,000 per series and 12 series, which is more than a picture can show clearly.

**Is my data stored?** No. Plotpoint draws the chart and keeps a copy in memory for a while so it can answer quickly. Nothing is written to disk or sent anywhere. Remember that the numbers are in the link itself, so anyone with the link can see them.

**Is it free?** Yes. Plotpoint is open source, with no paid version. Hosting may cost something depending on where you run it.

## Want help?

Plotpoint is made by **Aman Dudeja**. If you'd like it set up for you, or charts and reports built into your product or emails, get in touch at **[amandudeja.com](https://amandudeja.com)**.

## Licence

Plotpoint is released under the [GNU Affero General Public Licence, version 3](LICENSE). You can use it, change it and run it for yourself or your company. If you offer a changed version as a service to other people, you need to share your changes under the same licence. That keeps improvements to a hosted tool open for everyone.

The fonts are under the SIL Open Font Licence (see [site/fonts](site/fonts/README.md) and [fonts](fonts)). The Plotpoint name and logo identify this project; see [docs/brand.md](docs/brand.md) for how to use them.

## Contributing

Bug reports, ideas and fixes are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

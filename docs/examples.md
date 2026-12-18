# All settings

Every chart is a link to `/chart` on your Plotpoint server, or a JSON `POST` to the same address. The settings are the same either way. In a link, separate them with `&` and write spaces as `+`.

In the examples, replace `https://your-plotpoint.example.com` with your own server's address.

## Settings

| In a link | In JSON | What it does | Default |
| --- | --- | --- | --- |
| `type` or `t` | `type` | `line`, `area`, `bar`, `hbar`, `pie`, `donut` or `sparkline` | `line` |
| `data` or `d` | `data`, or `series` | The numbers. In a link, separate series with `\|`. Leave a value empty for a gap. | |
| `names` or `n` | `series[].name` | Each series' name, separated with `\|` | |
| `labels` or `l` | `labels` | Names along the bottom (or down the side for `hbar`, or of each slice). Separate with commas, or with `\|` if your labels have commas in them. | |
| `title`, `subtitle` | `title`, `subtitle` | Text above the chart, up to 120 characters | |
| `width` or `w`, `height` or `h` | `width`, `height` | Size in pixels, 60 to 2000 wide and 30 to 2000 tall | 600 × 320; pie and donut 600 × 360; sparkline 160 × 40 |
| `format` or `f` | `format` | `svg` or `png`. You can also use `/chart.png` or `/chart.svg`. | `svg` |
| `scale` | `scale` | PNG sharpness, 1 to 4. `2` suits phones and modern screens. | `2` |
| `theme` | `theme` | `light` or `dark` | `light` |
| `colors` or `c` | `colors`, or `series[].color` | Hex colours in order, with or without `#` (write `#` as `%23` in a link) | Plotpoint's palette |
| `background` or `bg` | `background` | A hex colour, or `transparent` | the theme's |
| `stacked` | `stacked` | Stack series on top of each other (bar, area, hbar) | off |
| `values` | `values` | Print each value on the chart | off |
| `smooth` | `smooth` | Curve the lines (line, area, sparkline) | off |
| `dots` | `dots` | Show a dot on each point of a line | on up to 20 points |
| `legend` | `legend` | Show the key | on for several series, pie and donut |
| `grid` | `grid` | Show the grid lines | on |
| `min`, `max` | `min`, `max` | Fix the scale instead of fitting it to the numbers | |
| `prefix`, `suffix` | `prefix`, `suffix` | Text before and after numbers, like `$` or `%` (write `$` as `%24` and `%` as `%25` in a link) | |
| `decimals` | `decimals` | Decimal places, 0 to 6 | automatic |

For `on` and `off` settings, `1`, `true` and `yes` mean on; `0`, `false` and `no` mean off.

Big numbers are shortened: 1,200 shows as 1.2k and 3,400,000 as 3.4M.

## Every chart type

### Line

```
https://your-plotpoint.example.com/chart?type=line&title=Monthly+visitors&labels=Jan,Feb,Mar,Apr,May,Jun&data=1200,1900,1700,2400,2800,2600|800,1100,900,1500,1700,1600&names=Visitors|Sign-ups&smooth=1
```

### Area

Stacked, with a currency:

```
https://your-plotpoint.example.com/chart?type=area&title=Revenue+by+plan&labels=Q1,Q2,Q3,Q4&data=12,19,22,30|5,8,9,14&names=Pro|Team&stacked=1&prefix=%24&suffix=k
```

### Bar

```
https://your-plotpoint.example.com/chart?type=bar&title=Tickets+this+week&labels=Mon,Tue,Wed,Thu,Fri&data=12,19,7,15,9|10,16,9,13,11&names=Opened|Closed&values=1
```

### Sideways bar

Good for long labels and rankings:

```
https://your-plotpoint.example.com/chart?type=hbar&title=Most+visited+pages&labels=Home,Pricing,Blog,Docs,About&data=5400,3200,2100,1500,600&values=1
```

### Pie

```
https://your-plotpoint.example.com/chart?type=pie&title=Where+visitors+come+from&labels=Search,Direct,Social,Email&data=45,25,20,10&values=1
```

### Donut

Shows the total in the middle:

```
https://your-plotpoint.example.com/chart?type=donut&title=Project+budget&labels=Design,Build,Testing&data=30,50,20&prefix=%24&suffix=k&theme=dark
```

### Sparkline

A tiny line with no labels, for tables and text:

```
https://your-plotpoint.example.com/chart?type=sparkline&data=3,5,4,8,6,9,12,10,14
```

## JSON

Send the settings as JSON to `POST /chart`. A `series` list lets each series have its own name and colour:

```json
{
  "type": "bar",
  "title": "Tickets this week",
  "labels": ["Mon", "Tue", "Wed", "Thu", "Fri"],
  "series": [
    { "name": "Opened", "data": [12, 19, 7, 15, 9], "color": "#2F6BFF" },
    { "name": "Closed", "data": [10, 16, 9, 13, null], "color": "#FF4D6D" }
  ],
  "format": "png",
  "values": true
}
```

`null` leaves a gap. For one series, `"data": [12, 19, 7]` is enough.

## Other addresses

| Address | What it does |
| --- | --- |
| `/chart`, `/chart.png`, `/chart.svg` | Draws a chart. |
| `/health` | Says whether the server is up, and whether signed links are on. |
| `/` | The chart maker. |

## Errors

A link with a mistake still returns a picture, which says what's wrong, so you can see the problem wherever the chart was meant to be. The same message is in the `X-Plotpoint-Error` header. JSON requests get `{"error": "..."}` back instead.

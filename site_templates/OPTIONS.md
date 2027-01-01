# Style options

Everything a builder can offer. All keys live in `content.style`; every key has a default, so send only what changed.
An unknown or invalid value falls back to the default: the preview never fails because of a half-typed value.
All six designs honour every option.

## Choices

| Key | Label | Values (label) | Default |
|---|---|---|---|
| `mode` | Theme | `design` (Design's own), `dark` (Dark), `light` (Light) | `design` |
| `heading_font` | Heading font | `design` (Design's own) or a font key below | `design` |
| `body_font` | Text font | `design` (Design's own) or a font key below | `design` |
| `radius` | Corners | `design` (Design's own), `sharp` (Sharp), `soft` (Soft), `round` (Round) | `design` |
| `spacing` | Spacing | `compact` (Compact), `regular` (Regular), `airy` (Airy) | `regular` |
| `motion` | Motion | `full` (Full), `calm` (Calm), `off` (Off) | `full` |
| `heading_weight` | Heading weight | `design` (Design's own), `regular` (Regular), `bold` (Bold), `black` (Heavy) | `design` |
| `heading_case` | Heading case | `design` (Design's own), `normal` (As typed), `upper` (Capitals) | `design` |
| `hero_align` | Opening text | `design` (Design's own), `left` (Left), `center` (Centred) | `design` |
| `project_layout` | Projects | `design` (Design's own), `grid` (Two columns), `list` (One column) | `design` |
| `effects` | Background effects | `full` (Full), `subtle` (Subtle), `off` (Off) | `full` |
| `photo_place` | Photo position | `about` (Beside About), `hero` (In the opening), `both` (Both) | `about` |
| `photo_shape` | Photo shape | `design` (Design's own), `circle` (Circle), `square` (Square), `portrait` (Portrait) | `design` |

`motion` is how things move; `effects` is how visible the animated canvas behind the page is.

## Colours

`accent` stays at the top level of the content, not in `style`.

| Key | Label | Value | Default |
|---|---|---|---|
| `background` | Background | `""` (from the theme) or `#rrggbb` | `""` |
| `text` | Text | `""` (from the theme) or `#rrggbb` | `""` |

A chosen `background` decides between the light and dark version by itself, whatever `mode` says, so text stays readable.

## Sliders

| Key | Label | Min | Max | Step | Default |
|---|---|---|---|---|---|
| `heading_scale` | Heading size | 0.7 | 1.35 | 0.05 | 1 |
| `text_scale` | Text size | 0.85 | 1.25 | 0.05 | 1 |

## Switches

| Key | Label | Default |
|---|---|---|
| `show_nav` | Show the menu | `true` |
| `show_credit` | Show "Made with Devfolio" | `true` |

## Text

| Key | Label | Max length | When empty |
|---|---|---|---|
| `nav_cta` | Menu button | 40 | the design's own word ("Contact") |
| `hero_button` | Opening button | 40 | the design's own words ("See the work") |
| `footer_text` | Footer line | 200 | the person's name |
| `page_title` | Browser tab title | 120 | the person's name |
| `page_description` | Search description | 300 | the intro |
| `custom_css` | Custom CSS | 4000 | nothing |

`custom_css` loses `<`, `@import`, `url(`, `image-set(` and backslashes. Useful variables: `--accent`, `--bg`, `--fg`, `--soft`, `--line`,
`--h-font`, `--b-font`. Each section can be targeted with `[data-section="projects"]` (or `"custom:<id>"`).

## Sections

| Key | Content it shows |
|---|---|
| `about` | `about`, `photo` |
| `projects` | `projects` |
| `skills` | `skills` |
| `experience` | `experience` |
| `education` | `education` |
| `achievements` | `achievements` |
| `contact` | `email`, `phone`, `location`, `links` |
| `custom:<id>` | the custom section with that id |

- `section_order`: list of keys. Default is the order above, custom sections just before `contact`. Keys left out are added in their default place.
- `hidden_sections`: list of keys. Hiding also removes the menu link. Old `show_projects`, `show_education`, `show_skills: false` still hide too.
- `section_titles`: `{key: "New title"}`, max 80. Empty means the design's own title. A custom section uses its `title`.
- A section with no content is left out by itself.
- Custom section `id`: 1 to 40 of `a-z 0-9 - _`. Anything else is cleaned; a missing id gets one from the title, duplicates get a number. Generate ids in the builder so order and hiding stay linked.

## Fonts

| Key | Name | Kind |
|---|---|---|
| `archivo` | Archivo | sans |
| `bricolage` | Bricolage Grotesque | sans |
| `general-sans` | General Sans | sans |
| `switzer` | Switzer | sans |
| `satoshi` | Satoshi | sans |
| `cabinet-grotesk` | Cabinet Grotesk | sans |
| `inter-tight` | Inter Tight | sans |
| `familjen` | Familjen Grotesk | sans |
| `space-grotesk` | Space Grotesk | sans |
| `manrope` | Manrope | sans |
| `clash-display` | Clash Display | display |
| `big-shoulders` | Big Shoulders Display | display |
| `syne` | Syne | display |
| `unbounded` | Unbounded | display |
| `doto` | Doto | display |
| `boska` | Boska | serif |
| `zodiak` | Zodiak | serif |
| `fraunces` | Fraunces | serif |
| `instrument-serif` | Instrument Serif | serif |
| `playfair` | Playfair Display | serif |
| `newsreader` | Newsreader | serif |
| `jetbrains-mono` | JetBrains Mono | mono |
| `dm-mono` | DM Mono | mono |
| `space-mono` | Space Mono | mono |

Each design's own pair: velocity `archivo`; vinyl `bricolage`; orbit `general-sans`; signal `doto` + `jetbrains-mono`;
reel `big-shoulders` + `inter-tight`; blueprint `familjen` + `dm-mono`.

## Limits

Longer values are cut, extra items dropped: name 120, headline 240, intro 600, about 4000, description 2000, other short text 200,
links 12, skills 60, projects 40, experience 30, education 20, achievements 40, custom sections 12 with 40 items each, tags 12.
Links accept `http`, `https`, `mailto`, `tel` or a bare domain (`github.com/me`); anything else becomes empty.

## What `/api/templates` adds for each design

- `defaults`: `{accent, style}` with every style key at its default.
- `titles`: the design's own section titles, for placeholders. `labels`: its menu words.
- `look`: its fonts and its dark and light colours (`bg`, `panel`, `fg`, `soft`), for swatches.

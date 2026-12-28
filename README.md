# Book Slider

An interactive digital book with realistic 3D page turns, built with plain HTML, CSS and JavaScript.

**Live demo:** _add the Vercel link here once the site is deployed_

## Overview

Book Slider presents a small book on a warm, editorial-style page. It has a charcoal cloth cover with a muted gold frame, ivory paper pages, a back cover, and page edges and shadows that give it depth. Pages turn like real paper: click the right page to go forward, or the left page to go back. Each sheet swings over the spine in 3D, darkening as it rises and casting a shadow on the page beneath.

It began as a basic slider with Previous/Next buttons on a black background. The original concept and page structure are kept: a front cover, pages 1 to 6 with empty image slots, and a back cover. The design, the page-turning, the navigation and the code have all been rebuilt.

## Features

- **Realistic page turns.**
  - Each sheet turns on the spine in 3D, with shading that follows its angle and a shadow cast on the page below.
  - The page edges thicken or thin on each side as you read.
  - A closed book is centred on screen and opens with a slide.
- **Click the pages to turn them.**
  - The right page goes forward and the left page goes back.
  - Under a mouse, the page edge lifts slightly and a small arrow shows the direction.
- **Every way to navigate stops at both ends:** clicks, taps, swipes, the ← → keys (also Page Up / Page Down) and the small Previous/Next buttons. You can never go before the front cover or past the back cover.
- **Quick presses are safe.** One page turns at a time. Up to two extra presses made during a turn are queued and then played in order. A press in the other direction replaces whatever was waiting.
- **Responsive.** Two facing pages on tablets, laptops, desktops and landscape phones; one page at a time on portrait phones, in the same reading order.
- **Accessible.**
  - The page click areas and controls are real buttons, with labels and visible focus rings.
  - Screen readers only read out the pages in view.
  - A "reduce motion" setting changes pages instantly, without the 3D turn.
- **Optional page-turn sound.** A soft paper rustle (4 KB) with an on/off button. The choice is remembered.
- **Lightweight.** No frameworks, libraries or build step: about 40 KB of code and styles, plus about 90 KB of fonts.

## Technologies

- HTML5 with semantic sections, `<figure>` pages and accessible buttons.
- CSS:
  - custom properties for the theme and sizes;
  - container query units for sizing the book;
  - 3D transforms (`perspective`, `preserve-3d`, `backface-visibility`);
  - `prefers-reduced-motion`.
- JavaScript (ES2017, no libraries). `requestAnimationFrame` drives each turn so the angle, shading and cast shadow stay in step.
- Self-hosted fonts:
  - [Cormorant Garamond](https://github.com/CatharsisFonts/Cormorant) for titles and page labels;
  - [Jost](https://github.com/indestructible-type/Jost) for the controls.
  - Both use the SIL Open Font License; the licences are in `assets/fonts/`.

## Page navigation

| Action | Forward | Back |
| --- | --- | --- |
| Mouse | Click the right page (or the closed cover) | Click the left page (or the closed back cover) |
| Touch | Tap the right part of the page, or swipe left | Tap the left part, or swipe right |
| Keyboard | → or Page Down. Enter or Space on a focused page | ← or Page Up. Enter or Space on a focused page |
| Buttons | Next (›) under the book | Previous (‹) under the book |

**Reading order**
- Two pages: Cover → Pages 1–2 → Pages 3–4 → Pages 5–6 → Back cover (5 steps).
- One page: Cover → Page 1 → … → Page 6 → Back cover (8 steps).

The label under the book shows where you are, for example "Pages 3–4 · 3 / 5".

**How it stays consistent.** `js/script.js` keeps one number: how many sheets lie on the left. Every input goes through one function, `go()`, which refuses to move past either cover. A turn:

1. lifts the top sheet of one pile above everything else;
2. animates it to the other side;
3. puts every sheet back into a single, known resting state: its angle, its stacking order and the visible pages.

Keys and buttons pressed during a turn are queued, not run at once. A swipe also cancels the tap that comes with it, so one swipe or one tap never turns two pages.

## Responsive behaviour

The book is always sized to fit both the width and the height of the screen, keeping the original 5 : 8 page proportions. It never scrolls sideways.

| Screen | Layout | Page size (examples) |
| --- | --- | --- |
| Small phone, portrait (320–374 px) | One page | 287 × 460 at 320 × 568 |
| Phone, portrait (375–767 px) | One page | 330 × 528 at 375 × 667; 344 × 550 at 390 × 844 |
| Phone, landscape | Two pages | 154 × 246 at 568 × 320; 196 × 313 at 844 × 390 |
| Tablet (768–1023 px) | Two pages | 342 × 548 at 768 × 1024 |
| Laptop (1024–1439 px) | Two pages | 391 × 625 at 1366 × 768 |
| Desktop (1440 px and up) | Two pages | 467 × 747 at 1440 × 900; up to 608 × 973 |

- Text on the pages scales with the page size.
- Rotating a phone or resizing the window keeps your place. For example, Pages 3–4 become Page 3 in the one-page layout.

## Adding your own pages

Pages are written in `index.html` in reading order. Each `.leaf` is one sheet of paper: its `page--front` shows on the right, and its `page--back` shows on the left after the sheet is turned.

- **Images:** put your files in `assets/images/` and fill in the empty `url()` on a page, for example `style="background-image: url('assets/images/page-2.jpg')"`. Images cover the whole page.
- **One image across two facing pages:** give both pages the same image and add the class `is-spread`. The left page then shows the left half, and the right page the right half, as in the original project.
- **Text:** the `<p>Page N</p>` labels are placeholders. Replace them with your own content, or delete them when a page is an image.
- **More pages:** add more `.leaf` blocks before the last one. The script counts the sheets and updates the labels by itself. The back cover must stay on the back of the last leaf.

## Project structure

```
book-slider/
├── index.html              the book: covers, pages (placeholders), click areas and controls
├── css/
│   └── style.css           theme, layout, book, pages and covers, controls, one-page layout, reduced motion
├── js/
│   └── script.js           page-turning engine: state, turns, queue, input (click, keys, swipe), layouts, sound
├── assets/
│   ├── images/             put your page images here (empty)
│   ├── sounds/
│   │   └── page-turn.mp3   soft page-turn sound, made for this project
│   ├── fonts/              Cormorant Garamond and Jost (woff2) and their licences
│   └── favicon.svg
├── docs/
│   └── screenshots/        images used in this README
└── README.md
```

## Running locally

Open `index.html` in a browser, or serve the folder:

```bash
cd book-slider
python3 -m http.server 8000
# then open http://localhost:8000
```

Any static server works, for example `npx serve .`

## Deploying on Vercel

The site is static, with no build step:

1. Push the folder to a GitHub repository and import it in Vercel.
2. For **Framework Preset**, choose **Other**.
3. Leave the build command empty, and leave the output directory as the project root.

## Screenshots

| Front cover | Open book |
| --- | --- |
| ![Closed book on its front cover](docs/screenshots/cover.jpg) | ![Two-page spread](docs/screenshots/spread.jpg) |

| A page turning | Phone, one page at a time |
| --- | --- |
| ![A page halfway through its turn](docs/screenshots/turning.jpg) | ![One-page layout on a phone](docs/screenshots/mobile.jpg) |

## Credits

- Fonts: Cormorant Garamond and Jost, SIL Open Font License 1.1.
- Page-turn sound: synthesised for this project.

# botnapkin

**English** | [한국어](README.ko.md)

**A mouse-first sketchbook for robot ideas, for when drawing in a notebook is too much trouble.**

It is not a CAD tool. It is for the idea stage. The app is in English by default; use the **한국어** button at the top to switch to Korean.

## What you can do

- Draw rough lines, rectangles and circles and have them tidied (one `Ctrl+Z` brings back your stroke)
- Place robot parts: wheel, track, flipper, arm link, motor, battery, board, sensor
- Add pin joints and swing parts with the mouse to check poses
- Mirror drawing, exact lengths, snapping to grid, points and 15° angles
- Multiple idea boards, notes, references (links and images), tracing over photos
- Save to a local file or a folder (git repository), export PNG and SVG

## Run

Requires [Node.js](https://nodejs.org) 22.12 or newer. Same steps on Windows and Ubuntu.

```bash
npm install
npm run dev      # open the address shown in the terminal
npm test
npm run build    # static files in dist/
```

## Controls

Press `/` in the app for all shortcuts. Shortcuts also work while a Korean input method is on.

| Key | Action |
| --- | --- |
| `P` `L` `A` `R` `O` `T` | Pen, line, arrow, rectangle, ellipse, text |
| `1`–`8` | Parts |
| `J` / `V` | Pin joint / select and rotate |
| `S` `G` `M` | Shape tidying, grid, mirror |
| Wheel / right-drag | Zoom / pan |

## Saving

| Method | What it does | Support |
| --- | --- | --- |
| Autosave | Kept inside the browser. It is not a backup | All browsers |
| `.botnapkin` file | `Ctrl+S` / `Ctrl+O` | All browsers (Firefox downloads the file) |
| Folder | Use **Folder** to open a directory in your git repo, press `Ctrl+S`, then commit as usual | Chrome, Edge |

If the same project is open in two tabs, their autosaves overwrite each other.

### File format

```
my-robot/
  project.json        project name and board order
  boards/<id>.json    shapes, parts and joints (one object per line)
  notes/<id>.md       board notes
  refs.json           references
  assets/<hash>.webp  images (longest side up to 1600 px)
```

A `.botnapkin` file is this folder zipped. The board JSON schema is in [schema/board.schema.json](schema/board.schema.json). Units are mm, `y` points down, `r` is clockwise degrees.

Before pushing to a public repository, check that you have the right to publish your images. For other people's photos, keeping just the link is safer.

## Deploy to GitHub Pages

Set **Settings → Pages → Source** to **GitHub Actions**. Every push to `main` is then deployed. This works the same in a fork.

## Roadmap

- Connect to a GitHub repository from inside the app
- Read-only share links
- Offline install (PWA)
- Design comparison, rough weight and torque estimates, URDF export

CAD features (constraints, extrude, fillet, STEP) are out of scope.

## Contributing

Bug reports, feature requests and code changes are all welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)

The app uses the A2Z typeface (에이투지체) by Autonomous A2Z, under the SIL Open Font License 1.1, loaded from jsDelivr. Without a connection it falls back to a system font.

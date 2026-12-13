# Contributing

## Requests

Open an [issue](../../issues). English or Korean are both fine.

- **Bug:** what you did, what happened, what you expected. Include your browser and OS.
- **Feature:** start with the situation where something got in your way.

## Code changes

1. Fork the repository and create a branch.
2. `npm install`, then `npm run dev`.
3. Make sure `npm test` and `npm run build` pass.
4. Open a pull request.

## Principles

- This is a tool for **sketching ideas quickly with a mouse**. Changes that turn it into a CAD tool are not accepted.
- Keep the app's own code under 500 KB on first load (compressed; web fonts not counted). Add a dependency only when you really need it.
- Old files must keep opening. If you change the file format, check `FORMAT_VERSION` in `src/model/format.ts`.
- Do not write UI text directly in components. Add it to **every** language in `src/i18n.ts`.

## Layout

| Path | Contents |
| --- | --- |
| `src/model/` | Shapes, parts, joints, shape tidying, file format (testable without a UI) |
| `src/ui/` | Canvas and panels |
| `src/io/` | Autosave, files and folders, images, export |
| `src/store.ts` | State and undo |
| `src/i18n.ts` | UI text per language |

Code comments are currently in Korean.

To add a part, describe its outline and anchor points in `src/model/parts.ts`, add its name to `PART_KINDS` in `src/model/types.ts`, and give it a label in `src/i18n.ts`.

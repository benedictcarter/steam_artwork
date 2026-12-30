# Steam Art Studio

A browser editor for composing Steam store and library artwork. React, TypeScript, Vite and Fabric.js; no application backend. Imported artwork and fonts stay in the browser. Hosting serves only application files.

## Run locally

```powershell
npm ci
npm run dev
```

Open the Local URL printed by Vite. `npm run build` produces `dist/`; `npm test` runs document, pixel-export and project-round-trip checks. The render tests use Fabric's optional Node canvas/JSDOM dependencies.

## Workflow

1. Import PNG, JPG or WebP images. Import TTF/OTF/WOFF/WOFF2 fonts individually or in ZIP packs.
2. Drag an asset onto a target (clicking an image does not add it). Targets start transparent. Add editable text from the toolbar.
   To remove an image's background, click the eraser under it, click the background areas to clear, adjust Tolerance, raise Soften edges if a halo remains, tick Auto-crop to trim empty transparent edges, then Save as new asset. The original stays in the library.
3. Move/resize/rotate on canvas or use the inspector. Reorder layers by dragging the layer list or using its arrows. Visibility and locking are per placement.
4. Use Fit/Fill for artboard coverage. Crop fields trim an image placement using original source pixels; Reset restores it without altering the source.
5. Save a `.steamart` project. It is a ZIP containing a versioned manifest and original images/fonts. Open restores the editable document. Browser autosave is recovery convenience, not the portable project file.
6. Export a single file or a ZIP of selected targets. The App icon target (512 × 512, under Extras) exports `app-icon-512.png`, `app-icon-184.png` and `app-icon.ico` (16–256 px, every size re-rendered from the artwork). Export dimensions are independent of viewport zoom and display pixel density. Transparent backgrounds are retained.

Shortcuts: Ctrl/Cmd+Z undo; Ctrl/Cmd+Shift+Z redo; Ctrl/Cmd+D duplicate; Ctrl/Cmd+C/X/V copy/cut/paste the selected layers (pasting into another target scales the group to fit and centres it); Ctrl/Cmd+S save; Delete remove; arrow keys nudge (Shift = 10px). Pasted clipboard images are imported. Middle-drag pans the workspace. Drag a box or Shift-click to select several layers; drag any of them to move the group. The 3D tilt section leans a layer back or turns it like a door, with true perspective, and Camera distance sets how strong the effect is; the selection box wraps the tilted picture. Corner handles resize evenly along the diagonal; hold Shift to stretch.

Store and library presets follow [Valve's store documentation](https://partner.steamgames.com/doc/store/assets/standard), [library documentation](https://partner.steamgames.com/doc/store/assets/libraryassets), and [artwork rules](https://partner.steamgames.com/doc/store/assets/rules), checked 2026-11-13. The library-logo aspect ratio can be adjusted while keeping a 1280px width or 720px height. Optional page background is available under Manage targets.

## Make everything from one command

For scripts and AI assistants, or anyone who would rather write down a layout than drag it. No browser is needed:

```powershell
npm run make -- path\to\recipe.json path\to\output
```

From another project's folder, `node <path to this repo>/scripts/make.mjs` takes the same two paths.

It writes every PNG at its exact size, the app icon's three files, `sheet.png` (every target on one picture, with the small capsule again at 184 and 120 px wide, as Steam lists it) and a `.steamart` project, so you can open the result in the editor and carry on by hand. It then prints a `look:` line for anything a person would spot: a layer cut off at the edge, a picture blown up past its own size, text too big for its box, gaps in the background, or a logo that isn't see-through. Look at `sheet.png` before calling it finished. Give it a `.steamart` file in place of a recipe to export that project.

```json
{
  "name": "Tiny Lighthouse",
  "images": { "coast": "art/coast.png", "tower": "art/tower.png", "logo": "art/logo.png" },
  "fonts": { "title": "art/title.ttf" },
  "targets": {
    "header": [
      { "image": "coast", "fit": "fill", "focus": [0.5, 0.7] },
      { "image": "tower", "height": 0.9, "at": "bottom right" },
      { "image": "logo", "width": 0.5, "at": "top left", "margin": 0.05 }
    ],
    "vertical": [
      { "image": "coast", "fit": "fill" },
      { "text": "Tiny\nLighthouse", "font": "title", "size": 0.12, "at": "top", "margin": 0.05, "stroke": "#102030", "strokeWidth": 0.08 }
    ],
    "library-logo": { "hug": true, "layers": [{ "image": "logo" }] }
  }
}
```

File paths are relative to the recipe. Pictures are PNG or JPG, fonts TTF or OTF. Targets you leave out aren't made. Their names are `header`, `small`, `main`, `vertical`, `page-background`, `library-capsule`, `library-header`, `library-hero`, `library-logo` and `app-icon`; a wrong name or key stops the command and lists the right ones.

A target is a list of layers, back to front, or `{ "layers": [...], "background": "#rrggbb", "hug": true }`. `hug` shrinks the target to its first picture's shape, for the library logo. Each layer has either `image` or `text`:

| Key | For | Meaning |
|---|---|---|
| `fit` | image | `"fill"` covers the target; `"fit"` (the default) shows the whole picture |
| `focus` | image | with `fill`, the point `[x, y]` of the picture to keep in the middle |
| `crop` | image | the part to use, `[x, y, width, height]` |
| `width`, `height` | image | its size; the picture keeps its shape and fits inside both |
| `size` | text | letter height, as a share of the target's height (0.2) |
| `width` | text | the box the text wraps in (0.9) |
| `font`, `fill`, `align` | text | a name from `fonts`, a colour, and `left`, `center` or `right` |
| `stroke`, `strokeWidth` | text | outline colour, and its thickness as a share of `size` |
| `at` | both | `"top left"`, `"bottom"`, `"center"` and so on, or `[x, y]` for its middle |
| `margin` | both | gap to the edge, as a share of the target's shorter side |
| `turn`, `flip`, `opacity` | both | degrees about its middle; `true` to mirror it; 0 to 1 |
| `tiltX`, `tiltY`, `cameraDistance` | both | the editor's 3D tilt |

Every position and size is a share of the target from 0 to 1, so one layout carries over between targets of a similar shape.

## Scope and limits

- This release is the collage/layout layer plus click-to-clear background removal (connected similar colour, softened edges). AI cut-outs, lasso/mask painting and external-editor integration are not included.
- Image source limit: 50 MB/file and 60 megapixels. Expanded font packs: 50 MB. Project imports: 300 MB compressed / 250 MB asset bytes expanded. These are practical initial limits, not Steam limits.
- Steam screenshots, icons, event artwork and bundle-specific presets are outside this release. Store/library text and transparency guidelines remain a human review step.
- Browser storage is specific to this origin/browser and can be cleared. Download `.steamart` files to keep independent copies or move between the local and hosted app.

## Source organization

- `retouch.ts` / `RetouchDialog.tsx`: background removal, saved as a new asset.
- `model.ts`: versioned document, target presets and immutable edits.
- `files.ts`: local imports, font loading, ZIP project files and serialized IndexedDB autosave.
- `render.ts`: shared Fabric object creation and full-resolution export.
- `recipe.ts`: turns a recipe into the same project the editor opens.
- `review.ts`: the `look:` notes and `sheet.png`.
- `headless.ts`, `scripts/make.mjs`: the editor's own drawing code run in Node, and the command.
- `Artboard.tsx`: interactive canvases, coordinate scaling and Fabric object ownership.
- `useProject.ts`: history and autosave lifecycle.
- `App.tsx`: asset library, workspace, inspector and dialogs.

See [AGENTS.md](AGENTS.md) and [LESSONS_LEARNT.md](LESSONS_LEARNT.md) before changing the editor.

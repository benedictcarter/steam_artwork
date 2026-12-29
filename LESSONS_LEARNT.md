# Lessons learnt

## Match Fabric origins to document coordinates

During the first browser composition check (2026-11-13), images and text were displaced and clipped despite correct stored sizes. Fabric 7 defaults origins to the centre; our X/Y describes top-left. Set both origins explicitly in the shared object factory. Type checking and layout math tests did not reveal the mismatch; the rendered composition did.

## Share source bytes, not Fabric-owned image elements

The first pixel export tests (2026-11-13) failed on a second render of a reused image. Disposing a Fabric canvas disposes its image elements, so a global HTMLImageElement cache returned an invalid image to the next export. Give every FabricImage its own decoded element while sharing immutable source bytes in the project. Dispose replaced/canceled render objects too; removing them from a canvas is not disposal.

## Clipboard layers need real copy/paste events

The initial Ctrl+C/V handlers only maintained an in-memory layer, leaving the actual clipboard empty/stale; browser testing could not paste it and external image paste could be swallowed. Use copy/cut events to populate text/plain with the layer marker, and paste events to choose between incoming files and layer data. Leave text inputs and Fabric's text-editing textarea to the browser.

## The browser pane's Ctrl+C/V keys fire no clipboard events

Synthetic key presses from the in-app browser never raise `copy`/`paste`, so a copy-paste test there shows nothing (no toast, no paste) even when the code is right. Test by dispatching `new ClipboardEvent('copy'|'paste',{clipboardData:new DataTransfer()})` on the page. Cost a false "paste is broken" during the multi-select slice.

## Perspective tilt: canvas 2D has no projective transform

`ctx.transform` is affine only, so a trapezoid can't be drawn in one call. The tilt draws a 16×16 mesh of triangles, each clipped and drawn with its own affine map; each clip triangle is pushed out by one device pixel or hairline seams show. Camera distance is relative to the layer's half-diagonal and never closer than 1.05× the nearest corner, so extreme tilts can't divide by zero or flip behind the camera.

## Fabric's proportional corner scale favours the long side

Fabric scales a corner drag by (|x|+|y|)/(w+h), so on a wide layer only the sideways part of the pointer move counts and the corner feels stuck to left/right. `controls.ts` projects the pointer onto the diagonal instead: (|x|·w+|y|·h)/(w²+h²).

## Stopping the Vite task leaves node serving stale code

Stopping the background shell that ran `npx vite` left its node child alive on the port, and it kept serving an old `render.ts` (its watcher had missed the edits). The live page disagreed with passing tests for a whole debug round. Check `import('/src/x.ts')` in the page shows the new code; to restart, kill the node PID on the port, not just the shell.

## Never change the selection inside Fabric's `object:modified`

Fabric fires `object:modified` from inside `endCurrentTransform`, and only clears the transform after the handler returns. Discarding the active selection there ends the same transform again, which fires `object:modified` again: infinite recursion, "Maximum call stack size exceeded", and the canvas breaks. It hit every group move or resize. The handler now runs its work in a `queueMicrotask`, after the transform is closed.

## A picture scaled to exactly the target has see-through edges

Resizing blends a picture's outermost pixels with the nothing beyond them, so a `fill` that ended exactly on the target's edge came out with a slightly see-through border (2026-12-29). It can't be seen on a dark page, only counted: the review reported "0% of it is see-through". `recipe.ts` runs every fill 2 px past each edge (`BLEED`). The editor's own Fill still ends exactly on the edge.

## JSDOM reads a picture's data address letter by letter

The first `npm run make` took over 2 minutes for nine targets, and nearly all of it was JSDOM parsing and writing data addresses for large pictures, not drawing. `headless.ts` swaps in an `Image` that hands the bytes to node-canvas, and the command draws each target's review picture once and shares it. That made it 12 seconds. Profile before blaming the canvas.

## A Vite server used only to load modules still opens a port and shares a cache

`createServer({middlewareMode:true, hmr:false})` still opened the live-reload WebSocket on port 24678, and still rebuilt `node_modules/.vite`. Two copies of `npm run make` at once printed "Port 24678 is already in use", and about one run in six died with `EPERM` renaming the cache folder (2026-12-29). It would have done the same beside an open editor. `scripts/make.mjs` turns off `ws`, the config file and `optimizeDeps`. It passed when run alone, so test a command with several copies at once.

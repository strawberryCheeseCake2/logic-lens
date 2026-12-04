# Finalize an explored change into the sketch

The artist explored a change with Logic Lens and pressed Apply. Turn the exploration program into the plain p5.js sketch the artist now sees.

The input contains:
- `code`: the exploration program. It is the artwork plus a Logic Lens editing environment: tools, mechanism overlays, ghost candidates, handles, and tool switching. A prefix may set `window.logicLens.points` (handle positions, normalized) and `window.logicLens.entry` (the tool it opened with).
- `state`: the snapshot the program's `window.logicLens.capture()` returned at the moment the artist applied, or null when the program had none. It holds what the artist set through the tools: painted or brushed regions, sketched curves, demonstrated paths, selections, the chosen candidate logic, and its values.
- `change`: the title and explanation of the candidate being applied.

Return a short explanation (one or two sentences, in English, saying what was baked in) and the complete final JavaScript source without Markdown fences.

The final sketch must render exactly what the artist left on the canvas, with every manipulation written into ordinary code:
- Embed the captured values as constants or data literals, such as painted regions as shape lists or a grid, sketched curves and demonstrated paths as point arrays, and handle positions as numbers. Feed them through the same logic they drove in the exploration program, so the effect appears in the same places with the same strength.
- Keep the candidate logic that was active as the sketch's generative logic. Remove unselected candidates, tool switching and its key bindings, overlays, ghost layers, handles, labels, `capture`, and every editing read of `window.logicLens`, so the sketch runs standalone outside Logic Lens.
- Keep the original artwork's rendering, animation, canvas size, and any interaction that belongs to the artwork itself rather than to editing. A guarded `window.logicLens?.input` registration for artistic pointer input may stay.
- When `state` is null, use the program's current values together with the handle positions from the prefix.
- Do not add new features or change anything the artist did not touch.

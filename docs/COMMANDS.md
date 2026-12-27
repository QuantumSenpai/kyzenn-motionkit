# Native command matrix

All 79 IDs have local editors or workflow steps. IMPLEMENTED means a handler exists for the stated scope. PARTIAL covers constrained recipes or a subset of the operation. Verification is real Adobe execution only. No lowest verified Adobe version yet. UNTESTED applies to the native effect and its undo behavior. Both panel loaders are BLOCKED locally.

AE targets 26.5–26.9 with CEP 12. Pr targets 26.0 UXP. G = AE undo group, T = Premiere transaction on newly created clips. Sequence creation and file import have no rollback promise. Read-only transform copy and portrait validation need no undo. Premiere reel rows share one cuts builder and do not recreate style-specific motion. Existing tracks are never edited.

Phase 1 backend checkpoint · The shipped registry stays at 79. Selection-span adjustment and text, word selectors, palette targets, pixel stacks, beat markers and trim variants are private rehearsals or plans. No new native command is available to the panel. The authenticated companion accepts Dialogue and Music separately from visual Analyse. See [progress](../PROGRESS.md) for evidence.

Phase 2B audit codes apply to every row. T = missing native testing on both hosts. P = missing runtime permission or loader (approved CEP installation and UDT). I = unfinished implementation, H = no documented equivalent host API, C = unsupported property combination, A = architectural constraint, W = alternative workflow. All rows have T and P. H refers to direct parity only. UXP templates, generated footage and new sequences are alternatives. No registered command requires a media worker to execute its current native subset. Automatic cutouts would require a separate dependency. Premiere BLOCKED means there is no handler yet and parity has not been ruled out. UXP marker (sequence, tick, collision and label checks), bin, file picker and new-clip rotation keys are panel operations outside the registry.

|ID|Frontend|AE|Pr|Native API (AE / Pr)|Undo|Verification|Restriction|AE / Pr gaps|
|---|---|---|---|---|---|---|---|---|
|curve.curve-editor|IMPLEMENTED|PARTIAL|UNSUPPORTED|Property / KeyframeEase|G|UNTESTED|Adjacent numeric keys once per property. Protected holds and roving keys refused|C I / H W|
|motion.anchor-point|IMPLEMENTED|IMPLEMENTED|BLOCKED|AVLayer / Transform|G|UNTESTED|Static scale, angle and anchor. Up to 128 animated position keys|T / I A|
|motion.align|IMPLEMENTED|IMPLEMENTED|BLOCKED|AVLayer / Transform|G|UNTESTED|Legacy grouping only. Private trim and expansion plans have no panel route|T / I A|
|motion.distribute|IMPLEMENTED|IMPLEMENTED|BLOCKED|AVLayer / Transform|G|UNTESTED|Legacy grouping only. Private trim and expansion plans have no panel route|T / I A|
|motion.fit-and-fill|IMPLEMENTED|IMPLEMENTED|BLOCKED|AVLayer / Transform|G|UNTESTED|Unparented, unmasked, square pixels and quarter turns only|T / I A|
|motion.layer-stagger|IMPLEMENTED|IMPLEMENTED|BLOCKED|Layer.startTime|G|UNTESTED|Selection uses host order. Entire layer must fit|T / I A|
|motion.reverse-order|IMPLEMENTED|PARTIAL|BLOCKED|Layer.moveBefore / time remap|G|UNTESTED|Descending reverses contiguous layers. Reverse timing uses fresh time remap|C I / I A|
|motion.randomise|IMPLEMENTED|IMPLEMENTED|PARTIAL|AVLayer / Transform / ComponentParam|G / T|UNTESTED|Pr new sequences only, seed 24, amount capped at 100|T / I A|
|motion.rotation|IMPLEMENTED|IMPLEMENTED|PARTIAL|AVLayer / Transform / ComponentParam|G / T|UNTESTED|Legacy grouping only. Private trim and expansion plans have no panel route · New sequence only. Existing track locks cannot be inspected|T / I A|
|motion.flip|IMPLEMENTED|IMPLEMENTED|BLOCKED|AVLayer / Transform|G|UNTESTED|Legacy grouping only. Private trim and expansion plans have no panel route|T / I A|
|motion.null-controller|IMPLEMENTED|IMPLEMENTED|UNSUPPORTED|layers.addNull|G|UNTESTED|Legacy grouping only. Private trim and expansion plans have no panel route|T / H W|
|motion.precompose|IMPLEMENTED|IMPLEMENTED|UNSUPPORTED|layers.precompose|G|UNTESTED|Legacy grouping only. Private trim and expansion plans have no panel route|T / H W|
|motion.freeze-frame|IMPLEMENTED|IMPLEMENTED|BLOCKED|ADBE Time Remapping|G|UNTESTED|Legacy grouping only. Private trim and expansion plans have no panel route|T / I A|
|motion.trim|IMPLEMENTED|IMPLEMENTED|PARTIAL|Layer.inPoint / outPoint / VideoClipTrackItem.createSetEndAction|G / T|UNTESTED|Legacy grouping only. Private trim and expansion plans have no panel route · New sequence only. Existing track locks cannot be inspected|T / I A|
|motion.loop|IMPLEMENTED|PARTIAL|BLOCKED|Property / KeyframeEase|G|UNTESTED|Matching endpoints only. New repeats use linear keys|C I / I A|
|motion.motion-blur|IMPLEMENTED|PARTIAL|BLOCKED|Layer.motionBlur|G|UNTESTED|0 disables. Positive amounts enable layer and composition switches|C I / I A|
|motion.match-transform|IMPLEMENTED|IMPLEMENTED|BLOCKED|AVLayer / Transform|G|UNTESTED|First selected layer is the source. Static transforms only|T / I A|
|motion.keyframe-utilities|IMPLEMENTED|IMPLEMENTED|BLOCKED|Property / KeyframeEase|G|UNTESTED|Adjacent numeric keys once per property. Protected holds and roving keys refused|T / I A|
|reels.editorial-photography|IMPLEMENTED|PARTIAL|PARTIAL|addComp / layers.add / Project.createSequenceFromMedia|G|UNTESTED|Project stills, illustrative styling. Pr cuts only|I W / I A|
|reels.figma-playground|IMPLEMENTED|PARTIAL|PARTIAL|addComp / layers.add / Project.createSequenceFromMedia|G|UNTESTED|Project stills, illustrative styling. Pr cuts only|I W / I A|
|reels.infinite-canvas|IMPLEMENTED|PARTIAL|PARTIAL|addComp / layers.add / Project.createSequenceFromMedia|G|UNTESTED|Project stills, illustrative styling. Pr cuts only|I W / I A|
|reels.photo-mosaic|IMPLEMENTED|PARTIAL|PARTIAL|addComp / layers.add / Project.createSequenceFromMedia|G|UNTESTED|Project stills, illustrative styling. Pr cuts only|I W / I A|
|reels.scrapbook|IMPLEMENTED|PARTIAL|PARTIAL|addComp / layers.add / Project.createSequenceFromMedia|G|UNTESTED|Project stills, illustrative styling. Pr cuts only|I W / I A|
|reels.polaroid|IMPLEMENTED|PARTIAL|PARTIAL|addComp / layers.add / Project.createSequenceFromMedia|G|UNTESTED|Project stills, illustrative styling. Pr cuts only|I W / I A|
|reels.filmstrip|IMPLEMENTED|PARTIAL|PARTIAL|addComp / layers.add / Project.createSequenceFromMedia|G|UNTESTED|Project stills, illustrative styling. Pr cuts only|I W / I A|
|reels.contact-sheet|IMPLEMENTED|PARTIAL|PARTIAL|addComp / layers.add / Project.createSequenceFromMedia|G|UNTESTED|Project stills, illustrative styling. Pr cuts only|I W / I A|
|reels.newspaper-reveal|IMPLEMENTED|PARTIAL|PARTIAL|addComp / layers.add / Project.createSequenceFromMedia|G|UNTESTED|Project stills, illustrative styling. Pr cuts only|I W / I A|
|reels.minimal-documentary|IMPLEMENTED|PARTIAL|PARTIAL|addComp / layers.add / Project.createSequenceFromMedia|G|UNTESTED|Project stills, illustrative styling. Pr cuts only|I W / I A|
|reels.speaker-introduction|IMPLEMENTED|PARTIAL|PARTIAL|addComp / layers.add / Project.createSequenceFromMedia|G|UNTESTED|Project stills, illustrative styling. Pr cuts only|I W / I A|
|reels.group-photo-reveal|IMPLEMENTED|PARTIAL|PARTIAL|addComp / layers.add / Project.createSequenceFromMedia|G|UNTESTED|Project stills, illustrative styling. Pr cuts only|I W / I A|
|reels.photo-stack|IMPLEMENTED|PARTIAL|PARTIAL|addComp / layers.add / Project.createSequenceFromMedia|G|UNTESTED|Project stills, illustrative styling. Pr cuts only|I W / I A|
|reels.magazine-spread|IMPLEMENTED|PARTIAL|PARTIAL|addComp / layers.add / Project.createSequenceFromMedia|G|UNTESTED|Project stills, illustrative styling. Pr cuts only|I W / I A|
|reels.kinetic-photo-grid|IMPLEMENTED|PARTIAL|PARTIAL|addComp / layers.add / Project.createSequenceFromMedia|G|UNTESTED|Project stills, illustrative styling. Pr cuts only|I W / I A|
|reels.memory-wall|IMPLEMENTED|PARTIAL|PARTIAL|addComp / layers.add / Project.createSequenceFromMedia|G|UNTESTED|Project stills, illustrative styling. Pr cuts only|I W / I A|
|figma.multiplayer-cursor|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|figma.named-cursor|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|figma.cursor-drag|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|figma.selection-rectangle|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|figma.resize-handles|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|figma.frame-labels|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|figma.animated-comment-bubbles|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|figma.text-selection|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|figma.text-replacement|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|figma.animated-highlight|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|figma.auto-layout-rearrangement|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|figma.component-swap|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|figma.frame-duplication|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|figma.context-menu|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|figma.alignment-guides|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|figma.pixel-reveal|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|figma.infinite-canvas-zoom|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|figma.group-selection|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|figma.prototype-transition|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|figma.animated-measurement-indicators|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|typography.typewriter|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|typography.scramble|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|typography.word-reveal|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|typography.character-reveal|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|typography.kinetic-scale|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|typography.text-punch|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|typography.rolling-numbers|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|typography.masked-text|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|typography.tracking-reveal|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|typography.highlight-sweep|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|typography.text-replacement|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|typography.newspaper-headline|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|typography.speaker-lower-third|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|typography.subtitle-styling|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|typography.editorial-title|IMPLEMENTED|PARTIAL|UNSUPPORTED|addShape / addText|G|UNTESTED|Editable approximation. Check fonts and timing|I W / H W|
|typography.text-behind-subject|IMPLEMENTED|PARTIAL|UNSUPPORTED|layers.addText / moveAfter|G|UNTESTED|Selected alpha foreground or existing track matte required|I W / H W|
|speaker.select-portrait|PARTIAL|PARTIAL|UNSUPPORTED|selectedLayers / FootageItem.file|—|UNTESTED|Validate selected portrait filename only|I W / H W|
|speaker.configure-framing|PARTIAL|IMPLEMENTED|UNSUPPORTED|AVLayer / Transform|G|UNTESTED|Legacy grouping only. Private trim and expansion plans have no panel route|T / H W|
|speaker.add-subject-matte|PARTIAL|PARTIAL|UNSUPPORTED|AVLayer.setTrackMatte|G|UNTESTED|Adjacent matching hidden alpha still required|I W / H W|
|speaker.add-outline|PARTIAL|PARTIAL|UNSUPPORTED|layers.addShape|G|UNTESTED|Rectangular frame only|I W / H W|
|speaker.insert-speaker-name|PARTIAL|IMPLEMENTED|UNSUPPORTED|layers.addText|G|UNTESTED|Legacy grouping only. Private trim and expansion plans have no panel route|T / H W|
|speaker.insert-designation|PARTIAL|IMPLEMENTED|UNSUPPORTED|layers.addText|G|UNTESTED|Legacy grouping only. Private trim and expansion plans have no panel route|T / H W|
|speaker.entrance-animation|PARTIAL|IMPLEMENTED|UNSUPPORTED|AVLayer / Transform|G|UNTESTED|Legacy grouping only. Private trim and expansion plans have no panel route|T / H W|
|speaker.exit-animation|PARTIAL|IMPLEMENTED|UNSUPPORTED|AVLayer / Transform|G|UNTESTED|Legacy grouping only. Private trim and expansion plans have no panel route|T / H W|
|shape.rectangle|IMPLEMENTED|IMPLEMENTED|UNSUPPORTED|layers.addShape|G|UNTESTED|Editable approximation. Check fonts and timing|T / H W|

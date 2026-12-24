# Disposable Adobe smoke test · pending

Close production projects first. Use a fresh project and synthetic media only. Never run the checklist against event footage. Record host build, command, input, expected and observed values, undo result and status in COMPATIBILITY.md.

1. Load the approved CEP panel or UDT development plugin as described in README.
2. Confirm the panel identifies After Effects or Premiere, without a demo indicator.
3. Confirm the actual app version agrees with the displayed version.
4. Refresh and check the scratch project name.
5. Open a 1920 × 1080 composition or sequence at 29.97 fps. Check reported dimensions and rate.
6. Select a 2D test layer or two online stills in Project. Check selection counts.
7. Start from rotation 0°. AE applies Rotation 45°. Premiere uses Rotate 45° on a new sequence from the selected stills.
8. Inspect the actual native rotation and the panel readback. Expect 45°.
9. Undo the MotionKit edit in Adobe.
10. Confirm rotation returns to 0°. Sequence creation is separate. Refresh.
11. At an unused tick, add a MotionKit marker in the active timeline. Inspect its comment and exact time.
12. Undo that addition and verify the marker disappeared and existing markers survived. Close without saving.

If any step fails, stop that workflow, record the failure and inspect partial changes before retrying.

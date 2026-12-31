# Session 1 · Make an instrument

**Before class.** Open `apps/student-template` from a clean checkout and open `finished-example` in a separate VS Code window. Confirm the demo plays in the classroom browser. In the starter, enable audio and show where to find `src/01-pads.js`. Have the [student activity](../../../apps/student-template/activities/01-pads.md) and [answer file](../answers/01-pads.js) ready.

| Minutes | Facilitate |
| --- | --- |
| 0–5 | Play three sounds in the finished example. Switch to the starter and show the Kick pad. |
| 5–15 | In the starter, replace the comment inside `addPad("Kick", …)` with `machine.playPad("kick");`. Save, switch to the browser, enable audio, and tap Kick. Have everyone try the same edit. Pair up anyone whose server is still being set up. |
| 15–30 | Model adding the Snare block below Kick. After it works, point to the button label, then the ID inside `playPad`. Ask students to name a label they could change. |
| 30–50 | Have students add Open Hi-Hat using Snare as the example. Show the exact ID `hiHatOpen` where they can copy it. Do a quick round of repeated taps and troubleshoot silent pads. |
| 50–60 | Break. |
| 60–80 | Let pairs swap who edits and who tests. Try changing a label or the title in `index.html`. Check that the same pad sound still plays. |
| 80–100 | Do the partner check. Give students time to play their own short rhythm with all three pads. |
| 100–120 | Hear a few demos, save each person’s changes, and confirm everyone knows which folder is theirs. |

**Done.** Three pads produce distinct sounds. A student can point to the line that makes one of them play.

**If time is short.** Have everyone wire Kick. Give them the exact Snare and Hi-Hat blocks to paste and test, then run the partner check.

**If a pad stays silent.** Compare the starter with the finished example on the same Mac and browser. If the example plays, check audio activation, then check the student's pad ID and whether the command sits inside the braces. [MacBook troubleshooting](../macbook-setup.md#if-something-gets-stuck)

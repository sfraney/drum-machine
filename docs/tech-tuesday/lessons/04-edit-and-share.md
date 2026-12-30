# Session 4 · Fix it and take it with you

**Before class.** Open `start-session-04` and `finished-example`. Check where the browser saves files on the class Mac. Rehearse deleting the first hi-hat, opening the downloaded JSON in a fresh tab, and previewing the WAV in Finder. Have the [student activity](../../../apps/student-template/activities/04-edit-and-share.md) and [answer file](../answers/04-edit-and-share.js) ready.

| Minutes | Facilitate |
| --- | --- |
| 0–5 | In the finished app, play the practice beat, then delete the first hi-hat. Listen for the gap. |
| 5–15 | In `src/04-edit-and-share.js`, add the setup block from activity step 1. Load the practice beat, play it, and switch the editor to Hi-hats. Show the first hit at step 3. |
| 15–35 | Add `machine.deleteLayerEvent(layer.id, hit.pad, hit.step)`. After saving, load the example again. Delete that first hi-hat while playback runs. Point out how the three arguments identify the exact hit. |
| 35–50 | Wire Save Project and Open Project. Explain that the JSON is the editable project. Save and look at the JSON in Downloads. |
| 50–60 | Break. |
| 60–80 | Wire Export Audio. After the browser reloads, load and edit the practice beat again. Save JSON and export the WAV from this same version of the beat. |
| 80–100 | Open a fresh browser tab, enable audio, and reopen the JSON. Check the edited hit list and listen. Find the WAV in Finder and preview it with Space. |
| 100–120 | Trade demos, make a beat from scratch if time allows, and give students time to keep both files and a copy of their code. |

**Done.** The reopened JSON retains the edited layer, and the downloaded WAV plays outside the app.

**If time is short.** Build the delete operation as the coding exercise and paste the three file-button connections from the answer. Protect time for the JSON round trip and WAV playback.

**If a student wants to keep their current beat before importing.** Use Save Project before clicking Open Project. Opening in a fresh tab is useful for the round-trip check. Reloading the app clears its current in-memory beat. [Project formats and WAV](../../../packages/drum-machine/README.md#projects-and-persistence)

# Session 3 · Build it up

**Before class.** Start with `start-session-03`, which has pads and transport. Rehearse the demo in `finished-example`. Have the [student activity](../../../apps/student-template/activities/03-layer-a-beat.md) and [answer file](../answers/03-layer-a-beat.js) ready.

| Minutes | Facilitate |
| --- | --- |
| 0–5 | Record a kick take. While the kick repeats, play a snare take on a later pass. Wait for its row, then mute each take in turn. |
| 5–15 | In `src/03-layer-a-beat.js`, add the activity’s setup block with `showSection`, the two named functions, and `showLayers`. Record a take and point to its row. |
| 15–30 | Change the label to include `layer.events.length`. Save and record another take for feedback. Explain that the app receives a list of takes, and the label function describes one item from that list. |
| 30–50 | Add `machine.setLayerMuted(layer.id, !layer.muted)`. Try one layer and show what happens when the same button is used twice. |
| 50–60 | Break. |
| 60–80 | Have pairs record two layers. Tell them to keep recording after the first pass, listen for the kick, and play a snare on a later pass. Give them time to wait for the second row and try both mute buttons. |
| 80–100 | Let each pair build a beat with a layer that uses two different pads. Swap who performs and who works the controls. |
| 100–120 | Show independent mute and unmute, then save the code. Point out where the hit list will go in session 4. |

**Done.** Both layers sound together, and either one can be muted and restored while the other keeps playing.

**If time is short.** Give students the setup block and have them add the mute command. Keep enough time to hear the two-layer test.

**If students feel rushed at 90 BPM.** After the first take finishes, let one pass go by quietly while listening. Play the second take whenever ready. The app reports the take number and only keeps passes containing hits.

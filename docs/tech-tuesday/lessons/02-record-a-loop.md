# Session 2 · Catch a beat

**Before class.** Open `start-session-02` and `finished-example` in separate windows. On the finished app, rehearse four count-in clicks, then four beats of playing at 90 BPM. Lift your hands as soon as that pass finishes. Have the [student activity](../../../apps/student-template/activities/02-record-a-loop.md) and [answer file](../answers/02-record-a-loop.js) ready.

| Minutes | Facilitate |
| --- | --- |
| 0–5 | Demo hearing a performance come back while your hands are off the pads. |
| 5–15 | In `src/02-record-a-loop.js`, show `showSection("transport")` and the Record handler from activity step 1. Enable audio and test the count-in. |
| 15–30 | Have students record a single kick or a few hits after the count-in. Point out when the status changes to Recording, then listen for the repeat. Explain that an empty pass adds no layer. |
| 30–50 | Wire Stop using `machine.stop()`. Saving reloads the app, so make a new take. Wait for it to repeat before trying Stop. |
| 50–60 | Break. |
| 60–80 | Give students the button ID `play` and the command `machine.start()`. Have them build the handler using Stop as the example. Test Record, Stop, and Play in that order. |
| 80–100 | Pair-test the workflow. Let students try different short patterns and catch mistakes in the timing of the count-in. |
| 100–120 | Demo a take, stop and resume it, then save the code and close the server. |

**Done.** A performance repeats, stops, and plays again on demand. The library keeps the first nonempty take and repeats it. It continues capturing later passes; ask students to leave those passes empty for this session.

**If time is short.** Wire Record together, then paste the working Stop and Play handlers and have students explain which button controls which action.

**If the recording is empty.** Count aloud during the count-in, signal the start of recording, and wait for the next pass before pressing Stop. If students want to start a new recording while already playing, press Stop first. [Recording API](../../../packages/drum-machine/README.md#recording-and-layers)

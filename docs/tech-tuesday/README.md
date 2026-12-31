# Tech Tuesday teaching packet

The MacBook guide walks you through running `apps/student-template`, checking audio, and preparing the recovery copies and finished demo. [MacBook setup and rehearsal](macbook-setup.md)

## Handoff

The course takes four two-hour sessions. Students build a plain JavaScript browser app and use the shared drum-machine library for audio, timing, and project data. Each person works in `apps/student-template` in their own copy of the repo and edits one lesson file per week. The starter includes all four files. The recovery copies have earlier sessions already wired up. [Student start page](../../apps/student-template/START-HERE.md)

| Session | Facilitator plan | Student activity | Done when | Recovery folder |
| --- | --- | --- | --- | --- |
| 1 | [Make an instrument](lessons/01-pads.md) | [Pads](../../apps/student-template/activities/01-pads.md) | Three pads play three distinct sounds | `apps/student-template` |
| 2 | [Catch a beat](lessons/02-record-a-loop.md) | [Record a loop](../../apps/student-template/activities/02-record-a-loop.md) | A take repeats and can be stopped and replayed | `start-session-02` |
| 3 | [Build it up](lessons/03-layer-a-beat.md) | [Layers](../../apps/student-template/activities/03-layer-a-beat.md) | Two takes play together and either one can be muted | `start-session-03` |
| 4 | [Fix it and take it with you](lessons/04-edit-and-share.md) | [Edit and share](../../apps/student-template/activities/04-edit-and-share.md) | A removed hit stays gone in a reopened project, and its WAV plays outside the app | `start-session-04` |

The generated `finished-example` has all four sessions complete. The completed source files are also in [answers](answers/). Demo from these copies and keep them handy when a student needs to compare one block of code. Each generated app also includes the practice beat from [practice-beat.json](../../apps/student-template/example/practice-beat.json).

## Rehearse the handoff

- **Build it yourself.** Use a fresh starter and follow the four student activities in order. Keep the facilitator plans nearby. If you get stuck, try the troubleshooting table, then compare the current answer file. Record where a guide made you guess.
- **Have your teaching partner start at session 3.** Give them the table above and a `start-session-03` folder. They should get to two audible layers and demonstrate muting either one without a walkthrough.
- **Check the first 15 minutes with a beginner if you can.** Aim for them to hear the Kick they wired and to start making a second pad from the example. During class, use the first successful sound as the cue to check who needs help before moving on.
- **Keep pairs moving.** One person can drive the editor while the other tests in the browser, then swap. Have a working copy ready for a late arrival or a laptop that needs attention.

See the [curriculum brief](../tech-tuesday-curriculum.md) for the course goals.

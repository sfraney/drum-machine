# Repository guidance

## Project

This repository is a prototype for a mobile-friendly, live drum performance and looping app. Read `docs/drum-machine-project-plan.md` for the product goals, phased roadmap, and acceptance criteria.

## Product priorities

- Prioritize responsive touch pad playback, then a reliable shared musical clock, recording, looping, and overdubbing.
- Treat each recorded performance as a layer that may contain hits from multiple pads.
- Keep the timeline editor and project persistence secondary to the core playable loop.
- Keep the initial app focused; avoid cloud accounts, collaboration, effects, and elaborate sound libraries unless the project plan changes.

## Technical direction

- The planned stack is TypeScript, React, Vite, and the Web Audio API. Confirm the actual setup before assuming dependencies or scripts exist.
- Keep audio and musical state independent of React UI state where practical.
- Use the Web Audio clock for musical scheduling. Do not use ordinary JavaScript timers to trigger scheduled musical events.
- Support touch and overlapping/repeated pad hits; account for mobile browser audio activation and lifecycle behavior.
- Keep sample paths and pad identifiers centralized and consistent with files under `apps/pad-room/public/samples/`.

## Working practices

- Follow the project plan's phases and exit criteria; avoid implementing later-phase features before the core audio workflow is working.
- Preserve the existing sample assets. Do not fetch or replace recordings without a clear request.
- Prefer small, focused changes that keep the prototype runnable and easy to inspect.
- Install dependencies from the repository root with `npm ci`. Run `npm test` and `npm run build` from the root to validate the workspaces.

## User Input
- Always use the `request_user_input` tool when asking clarifying questions before writing a plan.
- Never pass `autoResolutionMs` to `request_user_input` unless explicitly requested.
- Wait indefinitely for an explicit answer. Treat silence as a hard stop, never as approval to select a default or continue planning.

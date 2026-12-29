# Pad Room

Pad Room is a browser-based drum performance and looping app. Play drum samples from touch-friendly pads, record a performance against a musical loop, and build a beat by overdubbing separate layers.

## Features

- Ten built-in electronic drum pads with locally bundled WAV samples. Live hits can overlap and repeat.
- Configurable tempo (40–240 BPM), time signature, one-to-four-bar loop length, and four- or eight-part beat grid.
- Audio-clock transport with play, pause/resume, reset, an optional metronome, and a count-in before recording.
- Quantized loop recording and overdubbing. Each take becomes a separate layer and only takes with hits are kept.
- Layer selection, mute/unmute, and independent deletion.
- Timeline editing for the selected layer: add hits on empty grid positions, delete hits, or change a hit's pad.
- Automatic saving of the current project in browser IndexedDB, plus versioned project file import and export.
- Import review with replacement choices when a project refers to pad names unavailable in this version.
- WAV export of the rendered loop.

Audio scheduling uses the Web Audio clock. The browser requires a user gesture to enable audio, so use **Enable audio** when opening the app. Project autosave uses IndexedDB in the current browser; export a project file to move or back it up.

## Run locally

Requirements: Node.js 24 or a compatible recent Node.js release, and npm.

```sh
npm ci
npm run dev
```

Vite prints a local URL after startup. The development server binds to all interfaces, which can also make it reachable from a phone on the same network.

## Build the Android app

Requirements: Android Studio with a compatible JDK and Android SDK. Install the Android SDK Platform and Build Tools suggested by Android Studio. To install the app directly on a Pixel, also enable USB debugging and use Android Platform Tools (`adb`).

```sh
npm ci
npm run android:sync
npm run android:open
```

`android:sync` creates the production web build and copies it into the Capacitor Android project. `android:open` opens that project in Android Studio, where the debug app can be built and run on a connected device. The generated debug APK is at `android/app/build/outputs/apk/debug/app-debug.apk`. The installed app includes the UI and drum samples and does not need the Vite development server.

## Available commands

```sh
npm run dev       # Start the Vite development server
npm run build     # Type-check and create a production build in dist/
npm run preview   # Serve the production build locally
npm test          # Run the Vitest suite once
npm run test:watch # Run Vitest in watch mode
```

## Using the app

1. Open Pad Room and enable audio.
2. Set tempo, time signature, loop length, and grid before adding layers. Turn on the metronome if desired.
3. Tap pads for immediate playback. Press Record to count in and begin recording loop passes. Each completed pass with hits becomes a separate overdub layer; recording continues until you stop the transport.
4. Use Play to start or resume the transport, Stop to pause it, and Reset to return to the loop start.
5. In Layers, select a take to inspect its timeline. Tap an empty grid cell to add a hit, click a hit to delete it, or right-click/long-press a hit to change its pad.
6. Export the project as a Pad Room JSON file to back it up or move it to another device, or export the rendered loop as a WAV.

Tempo, time signature, loop length, and grid settings are locked once the project contains layers. Start a new project or remove its layers to change them.

## Project structure

- `src/audio/` contains the audio engine, transport, recorder, quantizer, loop scheduler, layer manager, persistence, and export code.
- `src/components/` contains the pad grid, layer controls, and timeline UI.
- `public/samples/electronic/` contains the bundled drum samples. Sample names and paths are centralized in `src/audio/samples.ts`.
- `drum-machine-project-plan.md` describes the product goals and development phases.

## Current status

This is an actively developed prototype. The repository includes the core performance and looping workflow, layer editing, local project persistence, project import/export, and WAV export. The Capacitor Android project is scaffolded; building and checking it on the Pixel devices remains to be done. Mobile browser audio behavior and latency should still be checked on target devices.

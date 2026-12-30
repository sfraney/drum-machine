# MacBook setup and rehearsal

Prepare the MacBooks before students arrive. Use the same browser and editor in rehearsal that you’ll use in class. This guide uses Visual Studio Code and starts with a current version of Chrome. Safari can open the app too. Rehearse browser audio and downloads on the actual class configuration.

## Get comfortable on one Mac first

1. The **Dock** has Finder, which opens folders and downloads. **Command-Space** opens Spotlight. Type `Terminal`, `Visual Studio Code`, or your browser name and press **Return** to open it.
2. **Command-S** saves a file. **Command-Tab** switches apps. **Command-R** reloads a browser page. **Control-C** in a terminal stops the running server. Command and Control are different keys.
3. To see the Mac type, open **Apple menu → About This Mac**. A line called **Chip** indicates Apple silicon. A line called **Processor** with Intel indicates an Intel Mac.
4. Install **Node.js 24 LTS** using the official macOS installer. Check for version 24 when choosing the download. Reopen Terminal after installing and run the commands below. If the MacBooks are managed, arrange installation with whoever administers them. [Node.js downloads](https://nodejs.org/en/download)
   ```sh
   node --version
   npm --version
   ```
   The first line should start with `v24.`. The second should print a version number.
5. Install VS Code for the Mac type above. Open the downloaded archive if Finder hasn’t expanded it, then drag **Visual Studio Code** to **Applications**. Open VS Code and use **File → Open Folder** to open a project. [VS Code for macOS](https://code.visualstudio.com/docs/setup/mac)

## Make the classroom copies

On your prep Mac, open the full drum-machine repository in VS Code and choose **Terminal → New Terminal**. Confirm the folder is the repo root by running `ls`. It should show `apps`, `packages`, and `package.json`. Run:

```sh
npm ci
npm run prepare:tech-tuesday
```

This creates `dist/tech-tuesday` with `student-starter`, three recovery copies, and `finished-example`. The folders include the library build, sample files, a package lock, and all four activities. If `dist/tech-tuesday` already exists, use those copies or generate a fresh set in a new output folder. For example:

```sh
npm run prepare:tech-tuesday -- ~/Desktop/tech-tuesday-rehearsal
```

Copy the **student-starter** folder for each student and keep the recovery and finished copies with the facilitators. If you distribute a ZIP, double-click it in Finder to extract it before opening the folder. Use a folder on a drive where the student can save changes. If you are already assigning individual Git repos, seed each one with the contents of its starter folder.

On each Mac, open that student’s copy in VS Code, choose **Terminal → New Terminal**, and run:

```sh
npm ci
npm run dev
```

The install needs access to the npm registry on the first setup. Install the recovery copies you expect to use as well so they’re ready if the classroom connection is slow. In Terminal outside VS Code, you can enter a folder by typing `cd ` with the space, dragging the folder from Finder into Terminal, and pressing **Return**.

## Smoke test

1. Open the **Local** URL Vite prints. Use that URL if Vite picks a port other than 5173. On the starter, verify **Enable audio** changes to **Audio ready**. Its Kick pad will gain sound during session 1.
2. Open `finished-example` as a separate VS Code folder. Install and run it using the same commands. Use its own printed URL, enable audio, and try all three pads with the sound output you’ll use in class.
3. Click **Load practice beat**, press **Play**, select **Hi-hats**, and remove the hit at step 3. Save and reopen the project in a fresh tab, then export a WAV. In **Finder → Downloads**, select the WAV and press **Space** to preview it.
4. Stop the test servers with **Control-C** in their terminals. On shared devices, show students which folder holds their code and where they can put a copy or exported files they want to keep. Use the center’s agreed method for taking work home.

## If something gets stuck

| What you see | What to check |
| --- | --- |
| `node` or `npm` says command not found | Quit and reopen Terminal or VS Code after installing Node. Run `node --version` again. Confirm the installer was Node.js 24 for macOS. |
| npm reports a missing `package.json` | In VS Code, open the actual app folder, then start a new terminal. Use `ls` to check that `package.json` and `src` are there. |
| The browser won’t connect | Find the running terminal and open its current **Local** address. If the terminal stopped, run `npm run dev` again. |
| A pad is silent | Click **Enable audio** and check the status. Check volume and the Mac’s selected output under **System Settings → Sound**. Confirm the finished example plays before debugging the student’s pad ID and code. |
| A browser error appears after a save | Check the first filename and line in the browser error overlay or terminal. Compare braces, quotes, and spelling with that lesson’s worked example. Use **Command-Z** in the editor and save if you want to return to the previous edit. |
| No layer appears | Wait through all four count-in beats, tap during **Recording**, and wait for the pass to finish before pressing Stop. A pass with zero hits adds no layer. |
| The project or WAV seems missing | Open **Finder → Downloads** and sort by date. Check the browser’s downloads panel for prompts or a renamed duplicate. Select the WAV and press **Space**. |
| A student needs a working copy now | Open today’s recovery folder separately. Keep their original folder so they can return to it. |

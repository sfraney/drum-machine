# Start here

You’ll build a drum machine in four sessions. Each time you make a change, save the file and try it in your browser.

## On your MacBook

1. Open **Finder** from the Dock. In your copy of the drum-machine repo, open `apps`, then `student-template`. You should see `package.json`, `src`, and `activities`.
2. In Visual Studio Code, choose **File → Open Folder** and select `student-template`. Choose **Terminal → New Terminal**. This opens a terminal already in the app folder.
3. If your facilitator has already installed the project, type `npm run dev` and press **Return**. For first-time setup, run `npm ci` in the top-level drum-machine folder, then return to the terminal in `student-template` and run `npm run dev`.
4. Open the **Local** address printed by the terminal. In VS Code, **Command-click** the address or copy it into your browser. Click **Enable audio** on the page, then follow today’s activity.
5. After editing, press **Command-S**. Return to the browser with **Command-Tab** and try your change. Enable audio again if the page reloads.

Keep the terminal running while you use the page. When you’re done, click in the terminal and press **Control-C** to stop the server. Your code changes are saved in your folder. Browser reloads reset the beat in memory. In session 4 you’ll learn to keep a beat by saving a project file.

## Open today’s activity

| Session | Activity | File to edit |
| --- | --- | --- |
| 1 | [Make an instrument](activities/01-pads.md) | `src/01-pads.js` |
| 2 | [Catch a beat](activities/02-record-a-loop.md) | `src/02-record-a-loop.js` |
| 3 | [Build it up](activities/03-layer-a-beat.md) | `src/03-layer-a-beat.js` |
| 4 | [Fix it and take it with you](activities/04-edit-and-share.md) | `src/04-edit-and-share.js` |

If you’re joining after session 1, ask for today’s **start-session** folder. Open that folder directly in VS Code. Run `npm ci` there once, then run `npm run dev`.

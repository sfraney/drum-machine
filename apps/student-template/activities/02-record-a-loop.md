# 2. Catch a beat

Open `src/02-record-a-loop.js`. Run the app and make sure the pads from session 1 work.

1. Below the imports, add this code. Save and enable audio. Click **Record**. Listen for four clicks. Start playing pads when the display changes from **Count-in** to **Recording**.
   ```js
   showSection("transport");

   onClick("record", () => {
     machine.startRecording();
   });
   ```
   The text `"record"` is the ID of the Record button on the page. The command inside the braces is what clicking it does.
2. After your first take, lift your hands and listen for it to repeat. Now add Stop below Record.
   ```js
   onClick("stop", () => {
     machine.stop();
   });
   ```
   Saving code reloads the app and clears the take. Enable audio, record again, let it repeat, then click **Stop**.
3. Use the Stop block as a model to wire the button with ID `"play"` to `machine.start()`. Save and make a fresh take. Stop it after you hear it repeat, then press **Play** and listen for the same take.

**Partner check.** Ask your partner to record a short pattern, stop it, and hear the same pattern again after pressing Play.

**Try it.** Start a recording and stay quiet for a full pass. Then tap a few hits in the following pass. Listen for when the app first has a take to repeat.

# 4. Fix it and take it with you

Open `src/04-edit-and-share.js`. Save and test each step in the browser. Each code save clears the current beat, so use **Load practice beat** to get your two layers back quickly.

1. Below the imports, add these lines. Save, enable audio, load the practice beat, and press **Play**. Choose **Hi-hats** in the Layer menu and find the hit at step 3.
   ```js
   showSection("editor");
   showSection("project-files");

   onClick("practice", loadPracticeBeat);

   showHits((layer, hit) => {
     // Put the edit here.
   });
   ```
2. Replace the comment inside `showHits` with this line. Save, reload the practice beat and play it. Select **Hi-hats** and delete the hit at step 3. The row disappears and you can hear the gap while the other layer keeps playing.
   ```js
   machine.deleteLayerEvent(layer.id, hit.pad, hit.step);
   ```
3. At the bottom, wire the three file buttons. The helpers are already imported at the top of the file.
   ```js
   onClick("save-project", saveProject);
   onClick("open-project", openProject);
   onClick("export-audio", exportAudio);
   ```
   Save the code, load the practice beat and remove a hit again. Click **Save Project** and find the JSON file in **Finder → Downloads**. Open a fresh browser tab at the same local address. Enable audio, click **Open Project**, choose your JSON file, and play the beat. Check that the hit you deleted is still missing.
4. Click **Export Audio**. Find the WAV file in Downloads. Select it and press **Space** to preview it in Finder. If needed, press the Play button in the preview. The WAV is for listening. Keep the JSON so you can come back and edit.

**Partner check.** Play the downloaded WAV and show the reopened project with the edited layer.

**Make it yours.** Record your own layered beat, make an edit, and keep both files.

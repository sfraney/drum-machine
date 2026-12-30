# 3. Build it up

Open `src/03-layer-a-beat.js`. You’ll show each recorded take as its own row. A layer can hold hits from any of the pads.

1. Below the imports, add these lines. Save, enable audio, and record one take. You should see a row with its name.
   ```js
   showSection("layers");

   function layerLabel(layer) {
     return layer.name;
   }

   function toggleMute(layer) {
     // We’ll wire this below.
   }

   showLayers(layerLabel, toggleMute);
   ```
2. Replace the line that starts with `return` with the line below. Save and record again. The row should now show how many hits the take contains.
   ```js
   return layer.name + " · hits: " + layer.events.length;
   ```
3. Replace the comment inside `toggleMute` with this line. `!layer.muted` flips the current setting.
   ```js
   machine.setLayerMuted(layer.id, !layer.muted);
   ```
   Save and enable audio. Press **Record** and play a few kick hits after the count-in. Once the first row appears, play some snare hits on a later pass while the kick repeats. Wait for a second row, then lift your hands. Mute either row and listen for the other one to keep playing. Unmute it to bring it back.

**Partner check.** Show two layers. Ask a partner to mute each one in turn and describe which sound disappeared.

**Try it.** Put two different sounds in a single take. Mute that layer and listen for both sounds to drop out together.

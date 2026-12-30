# 1. Make an instrument

Open `src/01-pads.js`. Start the app using [Start here](../START-HERE.md), click **Enable audio**, and try the Kick pad. The button is already on the page. You’ll give it a sound.

1. Replace the comment inside the Kick code with this line. Press **Command-S**, enable audio again if prompted, and tap **Kick**.
   ```js
   machine.playPad("kick");
   ```
   `playPad` is the command. The name in quotes tells it which sound to play.
2. Below the Kick block, add a second button. Save and try the two pads back to back.
   ```js
   addPad("Snare", () => {
     machine.playPad("snare");
   });
   ```
   The first name is the button label. The code inside the braces runs when you play it.
3. Use Snare as your example. Add an **Open Hi-Hat** button that plays `"hiHatOpen"`. Save and try all three.

**Partner check.** Play your partner’s three pads. Can you hear a different sound on each one? Try quick repeated taps.

**Make it yours.** Change the first name in quotes on one button. The name passed to `playPad` stays the same, so the button keeps its sound.

export function element(id) {
  return document.getElementById(id);
}

export function onClick(id, action) {
  element(id).addEventListener("click", action);
}

export function showSection(id) {
  element(id).hidden = false;
}

function setText(id, text) {
  const target = element(id);
  if (target.textContent !== text) target.textContent = text;
}

export function button(label, action) {
  const control = document.createElement("button");
  control.type = "button";
  control.textContent = label;
  if (action) control.addEventListener("click", action);
  return control;
}

export function addPad(label, play) {
  const pad = button(label);
  pad.className = "pad";
  pad.addEventListener("pointerdown", (event) => {
    if (event.button === 0 && !element("pads").disabled) play();
  });
  pad.addEventListener("click", (event) => {
    if (event.detail === 0 && !element("pads").disabled) play();
  });
  element("pad-grid").append(pad);
}

export function updateStatus({ audio, recording, transport }) {
  const ready = audio.status === "ready";
  const loading = audio.status === "loading";
  const counting = recording.phase === "count-in";
  const playing = transport.phase === "playing";
  element("enable-audio").hidden = ready;
  element("enable-audio").disabled = loading;
  setText("audio-status", {
    idle: "Enable audio to play.",
    loading: "Loading drum sounds…",
    ready: "Audio ready",
    error: audio.error ?? "Try enabling audio again.",
  }[audio.status]);
  element("pads").disabled = !ready;
  element("record").disabled = !ready || counting || playing;
  element("play").disabled = !ready || counting || playing;
  element("stop").disabled = !ready || (!counting && !playing);

  if (counting) {
    setText("loop-status", `Count-in · beat ${transport.pulse}`);
  } else if (recording.phase === "recording") {
    setText("loop-status", `Recording take ${recording.passNumber} · beat ${transport.pulse}`);
  } else {
    setText("loop-status", playing ? "Playing loop" : "Stopped · ready to count in");
  }

  const pass = recording.lastCompletedPass;
  if (pass?.events.length) {
    setText("pass-status", `Take ${pass.index} captured · ${pass.events.length} hits`);
  } else if (counting || !playing) {
    setText("pass-status", "");
  }
}

import type { ProjectWavOptions } from "../index.js";
import { validateProjectDocument } from "./Project.js";
import { getDurations } from "./Transport.js";
import { SampleLoader } from "./SampleLoader.js";

export async function renderProjectWav({ project: inputProject, pads, sampleRate = 44100 }: ProjectWavOptions): Promise<Blob> {
  const project = validateProjectDocument(inputProject) as ProjectWavOptions["project"];
  const config = {
    tempo: project.settings.tempo,
    numerator: project.settings.timeSignature.numerator,
    denominator: project.settings.timeSignature.denominator,
    loopBars: project.settings.loopBars,
  };
  const { loopSeconds, pulseSeconds } = getDurations(config);
  const frameCount = Math.ceil(loopSeconds * sampleRate);
  const context = new OfflineAudioContext(2, frameCount, sampleRate);
  const neededPads = new Set(project.layers.filter((layer) => !layer.muted).flatMap((layer) => layer.events.map((event) => event.pad)));
  const definitions = pads.filter((pad) => neededPads.has(pad.id));
  const missing = [...neededPads].filter((id) => !pads.some((pad) => pad.id === id));
  if (missing.length > 0) throw new Error(`Project refers to unavailable pads: ${missing.join(", ")}.`);

  const loaded = await new SampleLoader(definitions).load(context);
  const secondsPerStep = pulseSeconds / project.settings.subdivisionsPerBeat;
  for (const layer of project.layers) {
    if (layer.muted) continue;
    for (const event of layer.events) {
      const buffer = loaded[event.pad];
      if (!buffer) continue;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start(event.step * secondsPerStep);
    }
  }
  return encodeWav(await context.startRendering());
}

function encodeWav(audio: AudioBuffer): Blob {
  const channels = audio.numberOfChannels;
  const frameCount = audio.length;
  const bytesPerSample = 2;
  const dataSize = frameCount * channels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeText = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index));
  };

  writeText(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, audio.sampleRate, true);
  view.setUint32(28, audio.sampleRate * channels * bytesPerSample, true);
  view.setUint16(32, channels * bytesPerSample, true);
  view.setUint16(34, bytesPerSample * 8, true);
  writeText(36, "data");
  view.setUint32(40, dataSize, true);

  const channelData = Array.from({ length: channels }, (_, channel) => audio.getChannelData(channel));
  let offset = 44;
  for (let frame = 0; frame < frameCount; frame += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const sample = Math.max(-1, Math.min(1, channelData[channel]![frame]!));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += bytesPerSample;
    }
  }
  return new Blob([buffer], { type: "audio/wav" });
}

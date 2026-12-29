import type { PerformanceLayer } from "./LayerManager";
import type { LoadedSamples } from "./SampleLoader";

export async function renderLoopWav(
  layers: PerformanceLayer[],
  buffers: LoadedSamples,
  durationSeconds: number,
  sampleRate = 44100,
): Promise<Blob> {
  const frameCount = Math.ceil(durationSeconds * sampleRate);
  const context = new OfflineAudioContext(2, frameCount, sampleRate);

  for (const layer of layers) {
    if (layer.muted) continue;
    for (const event of layer.events) {
      if (event.positionSeconds < 0 || event.positionSeconds >= durationSeconds) continue;
      const source = context.createBufferSource();
      source.buffer = buffers[event.pad];
      source.connect(context.destination);
      source.start(event.positionSeconds);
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
      const sample = Math.max(-1, Math.min(1, channelData[channel][frame]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += bytesPerSample;
    }
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export function downloadWav(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

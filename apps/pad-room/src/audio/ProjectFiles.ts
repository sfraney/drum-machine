import { Capacitor, registerPlugin } from "@capacitor/core";
import { parseProjectText, serializeProject, type ProjectDocument } from "@pad-room/drum-machine";

type AndroidSaveResult = "saved" | "canceled";
export type ExportResult = AndroidSaveResult | "download-requested";

interface AndroidExportPlugin {
  begin(): Promise<{ id: string }>;
  append(options: { id: string; data: string }): Promise<void>;
  save(options: { id: string; filename: string; mimeType: string; size: number }): Promise<{ result: AndroidSaveResult }>;
  discard(options: { id: string }): Promise<void>;
}

const androidExport = registerPlugin<AndroidExportPlugin>("FileExport");
const chunkSize = 256 * 1024;

export async function readProjectFile(file: File): Promise<ProjectDocument> {
  return parseProjectText(await file.text());
}

export function exportProjectFile(project: ProjectDocument): Promise<ExportResult> {
  const blob = new Blob([serializeProject(project)], { type: "application/json" });
  return exportFile(blob, "pad-room-project.json");
}

export function exportWavFile(blob: Blob, filename: string): Promise<ExportResult> {
  return exportFile(blob, filename);
}

export function exportMidiFile(blob: Blob, filename: string): Promise<ExportResult> {
  return exportFile(blob, filename);
}

async function exportFile(blob: Blob, filename: string): Promise<ExportResult> {
  if (Capacitor.getPlatform() === "android") {
    const { id } = await androidExport.begin();
    try {
      for (let offset = 0; offset < blob.size; offset += chunkSize) {
        const data = await readBase64(blob.slice(offset, offset + chunkSize));
        await androidExport.append({ id, data });
      }
      const { result } = await androidExport.save({ id, filename, mimeType: blob.type, size: blob.size });
      return result;
    } catch (error) {
      await androidExport.discard({ id }).catch(() => undefined);
      throw error;
    }
  }

  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    return "download-requested";
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }
}

function readBase64(chunk: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      resolve(dataUrl.slice(dataUrl.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error("Could not read export data."));
    reader.onabort = () => reject(new Error("Reading export data was interrupted."));
    reader.readAsDataURL(chunk);
  });
}

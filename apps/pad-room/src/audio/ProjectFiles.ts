import { parseProjectText, serializeProject, type ProjectDocument } from "@pad-room/drum-machine";

export async function readProjectFile(file: File): Promise<ProjectDocument> {
  return parseProjectText(await file.text());
}

export function downloadProjectFile(project: ProjectDocument, filename = "pad-room-project.json"): void {
  const blob = new Blob([serializeProject(project)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export function downloadWav(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

import type { ProjectDocument } from "./Project";
import { parseProjectText } from "./Project";

export async function readProjectFile(file: File): Promise<ProjectDocument> {
  return parseProjectText(await file.text());
}

export function downloadProjectFile(project: ProjectDocument, filename = "pad-room-project.json"): void {
  const blob = new Blob([`${JSON.stringify(project, null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

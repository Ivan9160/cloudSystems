import type { CloudFile } from "../types";
export function formatBytes(bytes: number) {
  if (bytes < 1024)
    return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(1)} ${units[unit]}`;
}
export function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}
export function fileKind(file: CloudFile) {
  const mime = file.latestVersion?.mimeType ?? "";
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (mime.startsWith("image/") || /^(jpg|jpeg|png|gif|webp|svg|heic)$/.test(extension))
    return "image";
  if (mime.startsWith("video/") || mime.startsWith("audio/"))
    return "media";
  if (/^(pdf|docx?|xlsx?|pptx?|txt|csv|md|odt)$/.test(extension) || mime.startsWith("text/"))
    return "document";
  return "other";
}
export function fileExtension(name: string) {
  return name.includes(".") ? name.split(".").pop()!.toUpperCase() : "FILE";
}

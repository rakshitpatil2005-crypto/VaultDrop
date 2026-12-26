import { formatDistanceToNow, format, formatDistance } from "date-fns";

export function formatBytes(bytes: number, decimals = 1): string {
  if (!bytes || bytes <= 0) return "0 B";
  const k = 1024;
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(decimals))} ${units[i]}`;
}

export function timeAgo(ts: number): string {
  return formatDistanceToNow(new Date(ts), { addSuffix: true });
}

export function fmtDate(ts: number): string {
  return format(new Date(ts), "MMM d, yyyy HH:mm");
}

export function fmtShortDate(ts: number): string {
  return format(new Date(ts), "MMM d");
}

export function remaining(expiresAt: number, now = Date.now()): string {
  const diff = expiresAt - now;
  if (diff <= 0) return "expired";
  return formatDistance(new Date(0), new Date(diff), { includeSeconds: diff < 60_000 });
}

export function fileIcon(mime: string): string {
  if (!mime) return "📄";
  if (mime.startsWith("image/")) return "🖼️";
  if (mime.startsWith("video/")) return "🎬";
  if (mime.startsWith("audio/")) return "🎵";
  if (mime.includes("pdf")) return "📕";
  if (mime.includes("zip") || mime.includes("compressed")) return "🗜️";
  if (mime.includes("word") || mime.includes("document")) return "📝";
  if (mime.includes("sheet") || mime.includes("excel")) return "📊";
  if (mime.includes("presentation") || mime.includes("powerpoint")) return "📽️";
  if (mime.startsWith("text/")) return "📃";
  if (mime.includes("json")) return "🧾";
  return "📄";
}

export function typeLabel(mime: string): string {
  if (!mime) return "File";
  return mime.split("/")[0] || "File";
}

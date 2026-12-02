import type { MockComment } from "@/lib/mock/data";
import {
  formatSmpteTimecode,
  timeToFrame,
  type RationalFps,
} from "@/lib/timecode";

function csvEscape(value: string): string {
  const cleaned = value.replace(/\r?\n/g, " ");
  if (/[",]/.test(cleaned)) {
    return `"${cleaned.replace(/"/g, '""')}"`;
  }
  return cleaned;
}

/**
 * Exports root timecoded comments to RFC-4180 CSV (compatible with spreadsheets & Premiere Pro).
 */
export function exportCommentsToCsv(
  comments: MockComment[],
  fps: RationalFps,
  dropFrame: boolean
): string {
  const header = "Timecode,Frame,Author,Status,Comment,HasAnnotation";
  const roots = comments
    .filter((c) => c.parentId === null)
    .sort((a, b) => (a.timecodeMs ?? 0) - (b.timecodeMs ?? 0));

  const lines = roots.map((c) => {
    const frame =
      c.frameNumber ??
      (c.timecodeMs !== null ? timeToFrame(c.timecodeMs / 1000, fps) : 0);
    const tc = formatSmpteTimecode(frame, fps, dropFrame);
    const status = c.isResolved ? "Resolved" : "Open";
    const hasAnn = c.annotationJson && c.annotationJson.shapes.length > 0 ? "Yes" : "No";
    return [
      csvEscape(tc),
      String(frame),
      csvEscape(c.authorName),
      status,
      csvEscape(c.body),
      hasAnn,
    ].join(",");
  });

  return [header, ...lines].join("\n");
}

/**
 * Exports root timecoded comments to CMX 3600 EDL with DaVinci Resolve / Premiere marker lines.
 */
export function exportCommentsToEdl(
  comments: MockComment[],
  title: string,
  fps: RationalFps,
  dropFrame: boolean
): string {
  const safeTitle = title.replace(/[^a-zA-Z0-9 _.-]/g, "").slice(0, 64) || "ClipDeck";
  const lines: string[] = [
    `TITLE: ${safeTitle}`,
    `FCM: ${dropFrame ? "DROP FRAME" : "NON-DROP FRAME"}`,
    "",
  ];

  const roots = comments
    .filter((c) => c.parentId === null && c.timecodeMs !== null)
    .sort((a, b) => (a.timecodeMs ?? 0) - (b.timecodeMs ?? 0));

  roots.forEach((c, idx) => {
    const num = String(idx + 1).padStart(3, "0");
    const frame = c.frameNumber ?? timeToFrame((c.timecodeMs ?? 0) / 1000, fps);
    const tcIn = formatSmpteTimecode(frame, fps, dropFrame);
    const tcOut = formatSmpteTimecode(frame + 1, fps, dropFrame);
    const color = c.isResolved ? "ResolveColorGreen" : "ResolveColorBlue";
    const note = `${c.authorName}: ${c.body.replace(/\r?\n/g, " ")}`.slice(0, 200);

    lines.push(`${num}  001      V     C        ${tcIn} ${tcOut} ${tcIn} ${tcOut}`);
    lines.push(` |C:${color} |M:${note} |D:1`);
    lines.push("");
  });

  return lines.join("\n");
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

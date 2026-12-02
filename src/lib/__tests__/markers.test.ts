import { describe, expect, it } from "vitest";
import type { MockComment } from "@/lib/mock/data";
import { exportCommentsToCsv, exportCommentsToEdl } from "../export/markers";

const SAMPLE_COMMENTS: MockComment[] = [
  {
    id: "c1",
    assetVersionId: "v1",
    parentId: null,
    authorName: "Client Sarah",
    authorInitials: "CS",
    isGuest: true,
    timecodeMs: 500,
    frameNumber: 15,
    body: 'Lift "lower third", tighten cut',
    annotationJson: {
      version: 1,
      shapes: [
        {
          id: "s1",
          type: "rect",
          color: "#EF4444",
          strokeWidth: 0.005,
          x: 0.1,
          y: 0.2,
          w: 0.3,
          h: 0.2,
        },
      ],
    },
    isResolved: false,
    createdAt: "1h ago",
  },
  {
    id: "c2",
    assetVersionId: "v1",
    parentId: "c1",
    authorName: "Editor",
    authorInitials: "ED",
    isGuest: false,
    timecodeMs: null,
    frameNumber: null,
    body: "Reply should not be exported as timeline marker",
    annotationJson: null,
    isResolved: false,
    createdAt: "30m ago",
  },
];

describe("comment marker exporters (CSV & DaVinci/Premiere EDL)", () => {
  it("exports root comments to RFC-4180 CSV with proper quote escaping and skips replies", () => {
    const csv = exportCommentsToCsv(
      SAMPLE_COMMENTS,
      { fpsNum: 30, fpsDen: 1 },
      false
    );
    const lines = csv.split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe("Timecode,Frame,Author,Status,Comment,HasAnnotation");
    expect(lines[1]).toContain('00:00:00:15,15,Client Sarah,Open,"Lift ""lower third"", tighten cut",Yes');
  });

  it("exports root comments to CMX 3600 EDL with Resolve marker metadata", () => {
    const edl = exportCommentsToEdl(
      SAMPLE_COMMENTS,
      "Ben & Finn Cut",
      { fpsNum: 30000, fpsDen: 1001 },
      true
    );
    expect(edl).toContain("TITLE: Ben  Finn Cut");
    expect(edl).toContain("FCM: DROP FRAME");
    expect(edl).toContain("00:00:00;15 00:00:00;16");
    expect(edl).toContain("|C:ResolveColorBlue |M:Client Sarah:");
    expect(edl).not.toContain("Reply should not be exported");
  });
});

import { describe, expect, it } from "vitest";
import {
  annotationPayloadSchema,
  createCommentSchema,
} from "../schemas/annotation";

describe("annotation and comment zod schemas", () => {
  it("accepts a valid multi-shape annotation payload", () => {
    const res = annotationPayloadSchema.safeParse({
      version: 1,
      shapes: [
        {
          id: "shp_1",
          type: "freehand",
          color: "#EF4444",
          strokeWidth: 0.004,
          points: [
            [0.1, 0.2],
            [0.3, 0.4],
          ],
        },
        {
          id: "shp_2",
          type: "arrow",
          color: "#F59E0B",
          strokeWidth: 0.005,
          from: [0.2, 0.2],
          to: [0.6, 0.7],
        },
      ],
    });
    expect(res.success).toBe(true);
  });

  it("rejects out-of-range coordinates or disallowed colors", () => {
    const badCoord = annotationPayloadSchema.safeParse({
      version: 1,
      shapes: [
        {
          id: "shp_1",
          type: "rect",
          color: "#EF4444",
          strokeWidth: 0.004,
          x: 1.5,
          y: 0.2,
          w: 0.2,
          h: 0.2,
        },
      ],
    });
    expect(badCoord.success).toBe(false);

    const badColor = annotationPayloadSchema.safeParse({
      version: 1,
      shapes: [
        {
          id: "shp_1",
          type: "rect",
          color: "#123456",
          strokeWidth: 0.004,
          x: 0.1,
          y: 0.2,
          w: 0.2,
          h: 0.2,
        },
      ],
    });
    expect(badColor.success).toBe(false);
  });

  it("rejects more than 20 shapes", () => {
    const shapes = Array.from({ length: 21 }, (_, idx) => ({
      id: `shp_${idx}`,
      type: "rect" as const,
      color: "#6366F1" as const,
      strokeWidth: 0.004,
      x: 0.1,
      y: 0.1,
      w: 0.1,
      h: 0.1,
    }));
    expect(annotationPayloadSchema.safeParse({ version: 1, shapes }).success).toBe(false);
  });

  it("rejects threaded replies that carry a timecode or annotation", () => {
    const invalidReply = createCommentSchema.safeParse({
      body: "Replying to thread",
      parentId: "cmt-1",
      timecodeMs: 500,
    });
    expect(invalidReply.success).toBe(false);

    const validReply = createCommentSchema.safeParse({
      body: "Replying cleanly",
      parentId: "cmt-1",
    });
    expect(validReply.success).toBe(true);
  });
});

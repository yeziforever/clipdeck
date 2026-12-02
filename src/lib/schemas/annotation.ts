import { z } from "zod";

export const ANNOTATION_COLORS = [
  "#EF4444", // Studio Red
  "#F59E0B", // Amber
  "#10B981", // Emerald
  "#6366F1", // Indigo-Violet
  "#38BDF8", // Cyan
  "#F3F4F6", // Crisp White
] as const;

export type AnnotationColor = (typeof ANNOTATION_COLORS)[number];

const normalizedCoordSchema = z.number().min(0).max(1);
const pointSchema = z.tuple([normalizedCoordSchema, normalizedCoordSchema]);
const colorSchema = z.enum(ANNOTATION_COLORS);
const strokeWidthSchema = z.number().min(0.001).max(0.02);

export const freehandShapeSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("freehand"),
  color: colorSchema,
  strokeWidth: strokeWidthSchema,
  points: z.array(pointSchema).min(2).max(250),
});

export const arrowShapeSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("arrow"),
  color: colorSchema,
  strokeWidth: strokeWidthSchema,
  from: pointSchema,
  to: pointSchema,
});

export const rectShapeSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("rect"),
  color: colorSchema,
  strokeWidth: strokeWidthSchema,
  x: normalizedCoordSchema,
  y: normalizedCoordSchema,
  w: normalizedCoordSchema,
  h: normalizedCoordSchema,
});

export const ellipseShapeSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("ellipse"),
  color: colorSchema,
  strokeWidth: strokeWidthSchema,
  cx: normalizedCoordSchema,
  cy: normalizedCoordSchema,
  rx: normalizedCoordSchema,
  ry: normalizedCoordSchema,
});

export const annotationShapeSchema = z.discriminatedUnion("type", [
  freehandShapeSchema,
  arrowShapeSchema,
  rectShapeSchema,
  ellipseShapeSchema,
]);

export const annotationPayloadSchema = z
  .object({
    version: z.literal(1),
    shapes: z.array(annotationShapeSchema).min(1).max(20),
  })
  .refine(
    (payload) => new TextEncoder().encode(JSON.stringify(payload)).length <= 32_768,
    { message: "Annotation payload exceeds 32 KB limit" }
  );

export const createCommentSchema = z
  .object({
    body: z.string().trim().min(1, "Comment cannot be empty").max(2000),
    parentId: z.string().min(1).nullable().optional(),
    timecodeMs: z.number().int().min(0).nullable().optional(),
    frameNumber: z.number().int().min(0).nullable().optional(),
    annotationJson: annotationPayloadSchema.nullable().optional(),
    guestName: z.string().trim().min(1).max(80).optional(),
    guestEmail: z.string().trim().email().max(120).optional().or(z.literal("")),
  })
  .refine(
    (data) => {
      if (data.parentId) {
        return (
          data.timecodeMs == null &&
          data.frameNumber == null &&
          data.annotationJson == null
        );
      }
      return true;
    },
    {
      message: "Replies cannot carry timecodes or annotations",
      path: ["parentId"],
    }
  );

export type AnnotationShape = z.infer<typeof annotationShapeSchema>;
export type AnnotationPayload = z.infer<typeof annotationPayloadSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;

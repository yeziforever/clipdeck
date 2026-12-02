import { z } from "zod";

export const PART_SIZE_BYTES = 16 * 1024 * 1024; // 16 MiB (safe under Cloudflare 100MB cap)

export const initUploadSchema = z.object({
  workspaceId: z.string().uuid(),
  projectId: z.string().uuid(),
  folderId: z.string().uuid().nullable().optional(),
  assetId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1).max(200),
  contentType: z.string().trim().min(3).max(100).default("video/mp4"),
  declaredSizeBytes: z.number().int().positive().max(20 * 1024 * 1024 * 1024),
});

export const signPartsSchema = z.object({
  workspaceId: z.string().uuid(),
  partNumbers: z
    .array(z.number().int().min(1).max(10_000))
    .min(1)
    .max(10),
});

export const completeUploadSchema = z.object({
  workspaceId: z.string().uuid(),
  parts: z
    .array(
      z.object({
        partNumber: z.number().int().min(1).max(10_000),
        etag: z.string().min(1).max(256),
      })
    )
    .min(1),
  posterKey: z.string().min(1).max(512).nullable().optional(),
  spriteKey: z.string().min(1).max(512).nullable().optional(),
  durationMs: z.number().int().min(0).default(0),
  fpsNum: z.number().int().positive().default(30),
  fpsDen: z.number().int().positive().default(1),
  isVfr: z.boolean().default(false),
  dropFrame: z.boolean().default(false),
  width: z.number().int().min(0).default(0),
  height: z.number().int().min(0).default(0),
});

export const abortUploadSchema = z.object({
  workspaceId: z.string().uuid(),
  reason: z.string().max(300).optional(),
});

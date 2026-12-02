import { z } from "zod";

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(1, "Workspace name is required").max(80),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9-]+$/, "Slug must contain only lowercase letters, numbers, and hyphens")
    .optional(),
});

export const createProjectSchema = z.object({
  workspaceId: z.string().uuid("Valid workspaceId is required"),
  name: z.string().trim().min(1, "Project name is required").max(120),
  accentColor: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional(),
});

export const createFolderSchema = z.object({
  workspaceId: z.string().uuid("Valid workspaceId is required"),
  name: z.string().trim().min(1, "Folder name is required").max(100),
  parentId: z.string().uuid().nullable().optional(),
});

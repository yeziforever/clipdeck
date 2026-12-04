"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import { probeMp4HeaderBytes } from "@/lib/media/mp4-probe";
import {
  MOCK_ASSETS,
  MOCK_PROJECT,
  type MockAsset,
  type MockProject,
  type ReviewStatus,
} from "@/lib/mock/data";
import { saveLocalSessionAsset } from "@/lib/mock/local-session-store";
import { uploadMissingParts } from "@/lib/upload/multipart-client";
import { captureVideoMetaAndPoster } from "@/lib/upload/poster-capture";
import {
  AssetContextMenu,
  type CardContextMenuState,
} from "@/components/grid/AssetContextMenu";
import { AssetGrid } from "@/components/grid/AssetGrid";
import {
  CanvasContextMenu,
  NewFolderDialog,
  type ContextMenuPosition,
} from "@/components/grid/CanvasContextMenu";
import {
  ShareLinksPanel,
  type ShareLinkSummary,
} from "@/components/share/ShareLinksPanel";
import { ShareModal } from "@/components/share/ShareModal";
import {
  GlobalIconRail,
  type ActivityNotification,
} from "@/components/shell/GlobalIconRail";
import { ProjectSidebar } from "@/components/shell/ProjectSidebar";
import { PromptDialog } from "@/components/shell/PromptDialog";
import {
  TeamMembersModal,
  type WorkspaceMemberInfo,
} from "@/components/shell/TeamMembersModal";
import {
  TopBar,
  type GridAppearance,
  type ProjectSummaryOption,
  type VisibleCardFields,
} from "@/components/shell/TopBar";
import {
  UploadQueueDrawer,
  type UploadQueueItem,
} from "@/components/upload/UploadQueueDrawer";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEMO_DELETED_KEY = "clipdeck_demo_deleted_v1";
const DEMO_PURGED_KEY = "clipdeck_demo_purged_v1";

function readIdList(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string")
      : [];
  } catch {
    return [];
  }
}

function writeIdList(key: string, ids: string[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // Ignore storage quota errors
  }
}

interface ApiAssetRow {
  id: string;
  projectId: string;
  folderId: string | null;
  title: string;
  reviewStatus: ReviewStatus;
  activeVersionId: string | null;
  createdAt: string;
  posterUrl: string | null;
  spriteUrl: string | null;
  videoUrl?: string | null;
  commentCount: number;
  activeVersion: {
    id: string;
    versionNumber: number;
    sizeBytes: number;
    durationMs: number;
    fpsNum: number;
    fpsDen: number;
    isVfr: boolean;
    dropFrame: boolean;
    width: number;
    height: number;
    createdAt: string;
  } | null;
}

export default function ProjectPage() {
  const params = useParams<{ projectId: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectId = params.projectId;
  const isLiveUuid = UUID_RE.test(projectId);
  const workspaceIdFromUrl = searchParams.get("workspaceId");

  const [workspaceId, setWorkspaceId] = useState<string | null>(
    workspaceIdFromUrl
  );
  const [projectsList, setProjectsList] = useState<ProjectSummaryOption[]>(
    isLiveUuid ? [] : [{ id: MOCK_PROJECT.id, name: MOCK_PROJECT.name }]
  );
  const [workspacesList, setWorkspacesList] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const [teamMembers, setTeamMembers] = useState<WorkspaceMemberInfo[]>([]);
  const [myWorkspaceRole, setMyWorkspaceRole] = useState<"owner" | "member">(
    "owner"
  );
  const [workspaceInvitePath, setWorkspaceInvitePath] = useState<string | null>(
    null
  );
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<{
    id: string;
    name: string;
    email: string;
  } | null>(null);
  const [editNameOpen, setEditNameOpen] = useState(false);
  const [project, setProject] = useState<MockProject>(
    isLiveUuid
      ? {
          id: projectId,
          name: "Loading…",
          memberCount: 1,
          totalSizeBytes: 0,
          folders: [],
        }
      : MOCK_PROJECT
  );
  const [assets, setAssets] = useState<MockAsset[]>([]);
  const [deletedDemoAssets, setDeletedDemoAssets] = useState<MockAsset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(264);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [storageQuotaInfo, setStorageQuotaInfo] = useState<{
    usedBytes: number | null;
    limitBytes: number;
  }>({ usedBytes: null, limitBytes: 10 * 1024 ** 3 });

  useEffect(() => {
    let cancelled = false;
    fetch("/api/storage/quota")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: { usedBytes?: number | null; limitBytes?: number } | null
        ) => {
          if (!cancelled && data && typeof data.limitBytes === "number") {
            setStorageQuotaInfo({
              usedBytes:
                typeof data.usedBytes === "number" ? data.usedBytes : null,
              limitBytes: data.limitBytes,
            });
          }
        }
      )
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Load user's workspaces + current workspace team members (real live member count)
  useEffect(() => {
    if (!isLiveUuid || !workspaceId) return;
    let cancelled = false;

    fetch("/api/workspaces")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { workspaces?: Array<{ id: string; name: string }> } | null) => {
        if (!cancelled && Array.isArray(data?.workspaces)) {
          setWorkspacesList(data.workspaces);
        }
      })
      .catch(() => {});

    fetch("/api/profile")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            user?: { id: string; name: string; email: string };
          } | null
        ) => {
          if (!cancelled && data?.user) {
            setCurrentUser(data.user);
          }
        }
      )
      .catch(() => {});

    fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/members`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            members?: WorkspaceMemberInfo[];
            myRole?: "owner" | "member";
            invitePath?: string | null;
          } | null
        ) => {
          if (!cancelled && Array.isArray(data?.members)) {
            setTeamMembers(data.members);
            if (data.myRole) setMyWorkspaceRole(data.myRole);
            setWorkspaceInvitePath(data.invitePath ?? null);
          }
        }
      )
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isLiveUuid, workspaceId]);

  // Hydrate demo assets after filtering persisted soft-deletes & permanent deletes (zero flash)
  useEffect(() => {
    if (isLiveUuid) return;
    const deletedSet = new Set(readIdList(DEMO_DELETED_KEY));
    const purgedSet = new Set(readIdList(DEMO_PURGED_KEY));
    setAssets(
      MOCK_ASSETS.filter(
        (a) => !deletedSet.has(a.id) && !purgedSet.has(a.id)
      )
    );
    setDeletedDemoAssets(
      MOCK_ASSETS.filter(
        (a) => deletedSet.has(a.id) && !purgedSet.has(a.id)
      )
    );
    setIsLoading(false);
  }, [isLiveUuid]);
  const [showDeleted, setShowDeleted] = useState(false);
  const [showShareLinks, setShowShareLinks] = useState(false);
  const [shareLinksList, setShareLinksList] = useState<ShareLinkSummary[]>(
    isLiveUuid
      ? []
      : [
          {
            id: "demo-link-1",
            label: "Client Review Demo",
            scopeType: "project",
            hasPassword: true,
            allowComments: true,
            allowDownloads: false,
            expiresAt: null,
            revokedAt: null,
            createdAt: "Dec 2",
            shareUrl: "/s/demo-mythos-review",
          },
        ]
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ReviewStatus | "all">("all");
  const [sortBy, setSortBy] = useState<"newest" | "title" | "comments">(
    "newest"
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());
  const [shareOpen, setShareOpen] = useState(false);
  const [shareTarget, setShareTarget] = useState<{
    assetIds: string[];
    label: string;
  } | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [renameProjectOpen, setRenameProjectOpen] = useState(false);
  const [renameTargetAsset, setRenameTargetAsset] = useState<MockAsset | null>(
    null
  );
  const [contextMenu, setContextMenu] = useState<ContextMenuPosition | null>(
    null
  );
  const [cardContextMenu, setCardContextMenu] =
    useState<CardContextMenuState | null>(null);
  const [appearance, setAppearance] = useState<GridAppearance>({
    layout: "grid",
    size: "md",
  });
  const [visibleFields, setVisibleFields] = useState<VisibleCardFields>({
    status: true,
    meta: true,
    aspect: true,
  });
  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);
  const [versionTargetAsset, setVersionTargetAsset] =
    useState<MockAsset | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const updateQueueItem = useCallback(
    (id: string, patch: Partial<UploadQueueItem>) => {
      setUploadQueue((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
      );
    },
    []
  );

  const loadLiveProject = useCallback(async () => {
    if (!isLiveUuid) return;
    setIsLoading(true);
    setErrorMessage(null);

    try {
      let wsId = workspaceIdFromUrl ?? workspaceId;
      if (!wsId) {
        const wsRes = await fetch("/api/workspaces");
        if (wsRes.status === 401) {
          setErrorMessage("Please sign in at /login to view this workspace.");
          setIsLoading(false);
          return;
        }
        const wsData = (await wsRes.json()) as {
          workspaces: Array<{ id: string }>;
        };
        wsId = wsData.workspaces[0]?.id ?? null;
        if (wsId) setWorkspaceId(wsId);
      }

      if (!wsId) {
        setErrorMessage("No workspace found for your account.");
        setIsLoading(false);
        return;
      }

      const [projRes, foldersRes, assetsRes] = await Promise.all([
        fetch(`/api/projects?workspaceId=${encodeURIComponent(wsId)}`),
        fetch(
          `/api/projects/${projectId}/folders?workspaceId=${encodeURIComponent(wsId)}`
        ),
        fetch(
          `/api/projects/${projectId}/assets?workspaceId=${encodeURIComponent(wsId)}&includeDeleted=${showDeleted ? "true" : "false"}`
        ),
      ]);

      if (!assetsRes.ok) {
        throw new Error(`Failed to load project assets (${assetsRes.status})`);
      }

      const projData = (await projRes.json()) as {
        projects?: Array<{ id: string; name: string }>;
      };
      const foldersData = (await foldersRes.json()) as {
        folders?: Array<{ id: string; name: string }>;
      };
      const assetsData = (await assetsRes.json()) as { assets: ApiAssetRow[] };

      const allProjects = projData.projects ?? [];
      setProjectsList(allProjects);
      const matchedProject = allProjects.find((p) => p.id === projectId);

      const mappedAssets: MockAsset[] = assetsData.assets.map((row) => ({
        id: row.id,
        projectId: row.projectId,
        folderId: row.folderId,
        title: row.title,
        reviewStatus: row.reviewStatus,
        activeVersionId: row.activeVersionId ?? row.activeVersion?.id ?? row.id,
        commentCount: row.commentCount,
        uploadedBy: "Studio Member",
        createdAtLabel: new Date(row.createdAt).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        }),
        versions: row.activeVersion
          ? [
              {
                id: row.activeVersion.id,
                versionNumber: row.activeVersion.versionNumber,
                videoUrl: row.videoUrl ?? "",
                posterUrl: row.posterUrl ?? "",
                spriteUrl: row.spriteUrl ?? "",
                sizeBytes: row.activeVersion.sizeBytes,
                durationMs: row.activeVersion.durationMs,
                fpsNum: row.activeVersion.fpsNum,
                fpsDen: row.activeVersion.fpsDen,
                isVfr: row.activeVersion.isVfr,
                dropFrame: row.activeVersion.dropFrame,
                width: row.activeVersion.width || 1920,
                height: row.activeVersion.height || 1080,
                uploadedBy: "Studio Member",
                createdAt: row.activeVersion.createdAt,
              },
            ]
          : [],
      }));

      setProject({
        id: projectId,
        name: matchedProject?.name ?? "Studio Project",
        memberCount: 1,
        totalSizeBytes: mappedAssets.reduce(
          (sum, a) => sum + (a.versions[0]?.sizeBytes ?? 0),
          0
        ),
        folders: (foldersData.folders ?? []).map((f) => ({
          id: f.id,
          name: f.name,
          assetCount: mappedAssets.filter((a) => a.folderId === f.id).length,
        })),
      });
      setAssets(mappedAssets);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load project."
      );
    } finally {
      setIsLoading(false);
    }
  }, [isLiveUuid, projectId, showDeleted, workspaceId, workspaceIdFromUrl]);

  const loadShareLinks = useCallback(async () => {
    if (!isLiveUuid || !workspaceId) return;
    const res = await fetch(
      `/api/projects/${projectId}/share-links?workspaceId=${encodeURIComponent(workspaceId)}`
    );
    if (!res.ok) return;
    const data = (await res.json()) as {
      shareLinks: Array<{
        id: string;
        scopeType: "project" | "folder" | "assets";
        hasPassword: boolean;
        allowComments: boolean;
        allowDownloads: boolean;
        expiresAt: string | null;
        revokedAt: string | null;
        createdAt: string;
      }>;
    };
    setShareLinksList(
      data.shareLinks.map((l, idx) => ({
        ...l,
        label: `Review Link #${data.shareLinks.length - idx}`,
      }))
    );
  }, [isLiveUuid, projectId, workspaceId]);

  useEffect(() => {
    void loadLiveProject();
  }, [loadLiveProject]);

  useEffect(() => {
    if (showShareLinks) void loadShareLinks();
  }, [showShareLinks, loadShareLinks]);

  const handleRevokeShareLink = async (linkId: string) => {
    setShareLinksList((prev) =>
      prev.map((l) =>
        l.id === linkId ? { ...l, revokedAt: new Date().toISOString() } : l
      )
    );
    if (isLiveUuid && workspaceId) {
      await fetch(
        `/api/share-links/${linkId}?workspaceId=${encodeURIComponent(workspaceId)}`,
        { method: "DELETE" }
      );
    }
  };

  /**
   * Auto-starts background upload immediately after File Explorer selection
   * with 64KB faststart probe + browser poster capture.
   */
  const startBackgroundUpload = useCallback(
    async (file: File, targetAsset?: MockAsset | null) => {
      const queueId = `up_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setUploadQueue((prev) => [
        ...prev,
        {
          id: queueId,
          filename: file.name,
          sizeBytes: file.size,
          status: "probing",
          progressPct: 5,
        },
      ]);

      try {
        const headerBuf = await file.slice(0, 65_536).arrayBuffer();
        const probe = probeMp4HeaderBytes(new Uint8Array(headerBuf));
        // Allow standard MP4s even when the moov atom is at the end (HTTP Range 206 streams them fine);
        // only block non-MP4 containers or explicitly unsupported codecs (HEVC/ProRes).
        if (!probe.isMp4Container || (probe.isFaststart && !probe.isWebSafe)) {
          updateQueueItem(queueId, {
            status: "error",
            error:
              probe.reason ??
              "Unsupported container or codec. Run: npx tsx scripts/review-ingest.ts <file> --upload",
          });
          return;
        }

        const captured = await captureVideoMetaAndPoster(file);
        updateQueueItem(queueId, { status: "uploading", progressPct: 18 });

        // Demo mode: immediately preview locally with real captured poster frame
        if (!isLiveUuid || !workspaceId) {
          const localVideoUrl = URL.createObjectURL(file);
          if (targetAsset) {
            setAssets((prev) =>
              prev.map((a) => {
                if (a.id !== targetAsset.id) return a;
                const nextVer = (a.versions[0]?.versionNumber ?? 1) + 1;
                const newVerId = `ver_${Date.now()}`;
                return {
                  ...a,
                  activeVersionId: newVerId,
                  versions: [
                    {
                      id: newVerId,
                      versionNumber: nextVer,
                      videoUrl: localVideoUrl,
                      posterUrl: captured.posterPreviewUrl ?? "",
                      spriteUrl: "",
                      sizeBytes: file.size,
                      durationMs: captured.durationMs || 3000,
                      fpsNum: 30,
                      fpsDen: 1,
                      isVfr: false,
                      dropFrame: false,
                      width: captured.width || 1920,
                      height: captured.height || 1080,
                      uploadedBy: "You (Local Preview)",
                      createdAt: "Just now",
                    },
                    ...a.versions,
                  ],
                };
              })
            );
          } else {
            const newId = `local_${Date.now()}`;
            const verId = `ver_${Date.now()}`;
            const localAsset: MockAsset = {
              id: newId,
              projectId: project.id,
              folderId: selectedFolderId,
              title: file.name,
              reviewStatus: "needs_review",
              activeVersionId: verId,
              commentCount: 0,
              uploadedBy: "You (Demo)",
              createdAtLabel: "Just now",
              versions: [
                {
                  id: verId,
                  versionNumber: 1,
                  videoUrl: localVideoUrl,
                  posterUrl: captured.posterPreviewUrl ?? "",
                  spriteUrl: "",
                  sizeBytes: file.size,
                  durationMs: captured.durationMs || 3000,
                  fpsNum: 30,
                  fpsDen: 1,
                  isVfr: false,
                  dropFrame: false,
                  width: captured.width || 1920,
                  height: captured.height || 1080,
                  uploadedBy: "You (Demo)",
                  createdAt: "Just now",
                },
              ],
            };
            saveLocalSessionAsset(localAsset);
            setAssets((prev) => [localAsset, ...prev]);
          }
          updateQueueItem(queueId, { status: "done", progressPct: 100 });
          return;
        }

        // Live Postgres + StorageProvider multipart upload
        const initRes = await fetch("/api/uploads/init", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspaceId,
            projectId,
            folderId: selectedFolderId,
            assetId: targetAsset?.id ?? null,
            title: targetAsset?.title ?? file.name,
            contentType: file.type || "video/mp4",
            declaredSizeBytes: file.size,
          }),
        });
        if (!initRes.ok) {
          const err = (await initRes.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(err.error ?? `Upload init failed (${initRes.status})`);
        }
        const initData = (await initRes.json()) as {
          versionId: string;
          uploadId: string;
          storageKey: string;
          partSize: number;
        };

        const uploadStartedAt = performance.now();
        let completedPartsCount = 0;

        const completedParts = await uploadMissingParts({
          fileSize: file.size,
          readSlice: (start, end) => file.slice(start, end),
          state: {
            versionId: initData.versionId,
            uploadId: initData.uploadId,
            storageKey: initData.storageKey,
            partSize: initData.partSize,
            completedParts: [],
          },
          transport: {
            signParts: async (versionId, partNumbers) => {
              const res = await fetch(`/api/uploads/${versionId}/parts`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ workspaceId, partNumbers }),
              });
              if (!res.ok) throw new Error(`Part sign failed (${res.status})`);
              const data = (await res.json()) as {
                urls: Record<number, string>;
              };
              return data.urls;
            },
            uploadPart: async (url, chunk) => {
              const res = await fetch(url, {
                method: "PUT",
                body: chunk as Blob,
              });
              if (!res.ok) throw new Error(`Part upload failed (${res.status})`);
              const etag = res.headers.get("etag") ?? res.headers.get("ETag");
              if (!etag) throw new Error("Missing ETag from storage");
              return etag;
            },
          },
          onPartComplete: (_part, total) => {
            completedPartsCount += 1;
            const elapsedSec = Math.max(
              0.2,
              (performance.now() - uploadStartedAt) / 1000
            );
            const uploadedBytes = Math.min(
              file.size,
              completedPartsCount * initData.partSize
            );
            const bytesPerSec = uploadedBytes / elapsedSec;
            const speedMbps = (bytesPerSec * 8) / 1_000_000;
            const remainingBytes = Math.max(0, file.size - uploadedBytes);
            const etaSec =
              bytesPerSec > 0 ? Math.ceil(remainingBytes / bytesPerSec) : 0;
            const etaLabel =
              etaSec >= 60
                ? `${Math.ceil(etaSec / 60)}m left`
                : `${Math.max(1, etaSec)}s left`;
            const pct = Math.min(
              95,
              Math.max(10, Math.round((completedPartsCount / total) * 90))
            );
            setUploadQueue((prev) =>
              prev.map((item) =>
                item.id === queueId
                  ? {
                      ...item,
                      progressPct: pct,
                      speedMbps,
                      etaLabel,
                    }
                  : item
              )
            );
          },
        });

        const completeRes = await fetch(
          `/api/uploads/${initData.versionId}/complete`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              workspaceId,
              parts: completedParts,
              durationMs: captured.durationMs,
              fpsNum: 30,
              fpsDen: 1,
              isVfr: false,
              dropFrame: false,
              width: captured.width,
              height: captured.height,
            }),
          }
        );
        if (!completeRes.ok) {
          const err = (await completeRes.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(err.error ?? `Complete failed (${completeRes.status})`);
        }

        // Persist captured WebP poster thumbnail if browser decoded one
        if (captured.posterBlob && captured.posterBlob.size > 0) {
          await fetch(
            `/api/uploads/${initData.versionId}/poster?workspaceId=${encodeURIComponent(workspaceId)}`,
            {
              method: "POST",
              headers: {
                "Content-Type": captured.posterBlob.type || "image/webp",
              },
              body: captured.posterBlob,
            }
          ).catch(() => {
            // Non-fatal: card still falls back to video frame preview
          });
        }

        updateQueueItem(queueId, { status: "done", progressPct: 100 });
        await loadLiveProject();
      } catch (err) {
        updateQueueItem(queueId, {
          status: "error",
          error: err instanceof Error ? err.message : "Upload failed",
        });
      }
    },
    [
      isLiveUuid,
      loadLiveProject,
      project.id,
      projectId,
      selectedFolderId,
      updateQueueItem,
      workspaceId,
    ]
  );

  const activeFolder =
    project.folders.find((f) => f.id === selectedFolderId) ?? null;

  const displayedAssets = showDeleted && !isLiveUuid ? deletedDemoAssets : assets;

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = displayedAssets.filter((asset) => {
      if (!showDeleted && selectedFolderId && asset.folderId !== selectedFolderId) {
        return false;
      }
      if (!showDeleted && statusFilter !== "all" && asset.reviewStatus !== statusFilter) {
        return false;
      }
      if (q && !asset.title.toLowerCase().includes(q)) return false;
      return true;
    });

    if (sortBy === "title") {
      return [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    if (sortBy === "comments") {
      return [...list].sort((a, b) => b.commentCount - a.commentCount);
    }
    return list;
  }, [displayedAssets, selectedFolderId, showDeleted, searchQuery, statusFilter, sortBy]);

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    setSelectedIds((prev) => {
      const allSelected =
        filteredAssets.length > 0 &&
        filteredAssets.every((a) => prev.has(a.id));
      if (allSelected) return new Set();
      return new Set(filteredAssets.map((a) => a.id));
    });
  };

  const handleStatusChange = async (id: string, nextStatus: ReviewStatus) => {
    setAssets((prev) =>
      prev.map((a) => (a.id === id ? { ...a, reviewStatus: nextStatus } : a))
    );
    if (isLiveUuid && workspaceId) {
      await fetch(`/api/assets/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, reviewStatus: nextStatus }),
      });
    }
  };

  const handleDownloadAsset = async (asset: MockAsset) => {
    const active =
      asset.versions.find((v) => v.id === asset.activeVersionId) ??
      asset.versions[0];
    if (!active) return;

    if (isLiveUuid && workspaceId) {
      const res = await fetch("/api/media/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          assetVersionId: active.id,
          kind: "download",
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { url: string };
        window.open(data.url, "_blank", "noopener,noreferrer");
      }
      return;
    }

    if (active.videoUrl) {
      const link = document.createElement("a");
      link.href = active.videoUrl;
      link.download = asset.title;
      link.click();
    }
  };

  const handleDuplicateAsset = (asset: MockAsset) => {
    const copyId = `copy_${Date.now()}`;
    setAssets((prev) => [
      {
        ...asset,
        id: copyId,
        title: `${asset.title} (Copy)`,
        createdAtLabel: "Just now",
      },
      ...prev,
    ]);
  };

  const handleRenameAsset = (asset: MockAsset) => {
    setRenameTargetAsset(asset);
  };

  const handleConfirmRenameAsset = async (nextTitle: string) => {
    if (!renameTargetAsset || nextTitle === renameTargetAsset.title) return;
    const asset = renameTargetAsset;
    setAssets((prev) =>
      prev.map((a) => (a.id === asset.id ? { ...a, title: nextTitle } : a))
    );
    if (isLiveUuid && workspaceId) {
      await fetch(`/api/assets/${asset.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, title: nextTitle }),
      });
    }
  };

  const handleMoveAsset = async (assetId: string, folderId: string | null) => {
    setAssets((prev) =>
      prev.map((a) => (a.id === assetId ? { ...a, folderId } : a))
    );
    if (isLiveUuid && workspaceId) {
      await fetch(`/api/assets/${assetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, folderId }),
      });
    }
  };

  const handleBulkDeleteAssets = async (ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);

    // Trigger smooth 240ms shrink + fade exit animation before removing from DOM
    setDeletingIds((prev) => new Set([...prev, ...ids]));
    await new Promise((resolve) => window.setTimeout(resolve, 240));

    const targets = assets.filter((a) => idSet.has(a.id));
    setAssets((prev) => prev.filter((a) => !idSet.has(a.id)));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.delete(id);
      return next;
    });
    setDeletingIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.delete(id);
      return next;
    });

    if (!isLiveUuid) {
      if (targets.length > 0) {
        setDeletedDemoAssets((prev) => {
          const next = [...targets, ...prev];
          writeIdList(
            DEMO_DELETED_KEY,
            next.map((a) => a.id)
          );
          return next;
        });
      }
      return;
    }

    if (workspaceId) {
      await Promise.all(
        ids.map((id) =>
          fetch(
            `/api/assets/${id}?workspaceId=${encodeURIComponent(workspaceId)}`,
            { method: "DELETE" }
          )
        )
      );
    }
  };

  const handleDeleteAsset = async (assetId: string) => {
    await handleBulkDeleteAssets([assetId]);
  };

  const handleBulkRestoreAssets = async (ids: string[]) => {
    if (ids.length === 0) return;
    for (const id of ids) {
      await handleRestoreAsset(id);
    }
    setSelectedIds(new Set());
  };

  const handleBulkPermanentDeleteAssets = async (ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);

    setDeletingIds((prev) => new Set([...prev, ...ids]));
    await new Promise((resolve) => window.setTimeout(resolve, 240));

    if (!isLiveUuid) {
      setDeletedDemoAssets((prev) => {
        const next = prev.filter((a) => !idSet.has(a.id));
        writeIdList(
          DEMO_DELETED_KEY,
          next.map((a) => a.id)
        );
        return next;
      });
      writeIdList(DEMO_PURGED_KEY, [
        ...readIdList(DEMO_PURGED_KEY),
        ...ids,
      ]);
    } else {
      setAssets((prev) => prev.filter((a) => !idSet.has(a.id)));
      if (workspaceId) {
        await Promise.all(
          ids.map((id) =>
            fetch(
              `/api/assets/${id}?workspaceId=${encodeURIComponent(workspaceId)}&permanent=true`,
              { method: "DELETE" }
            )
          )
        );
      }
    }

    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.delete(id);
      return next;
    });
    setDeletingIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.delete(id);
      return next;
    });
  };

  const handleBulkStatusChange = async (ids: string[], next: ReviewStatus) => {
    if (ids.length === 0) return;
    for (const id of ids) {
      await handleStatusChange(id, next);
    }
    setSelectedIds(new Set());
  };

  const handleRestoreAsset = async (assetId: string) => {
    if (!isLiveUuid) {
      const target = deletedDemoAssets.find((a) => a.id === assetId);
      setDeletedDemoAssets((prev) => {
        const next = prev.filter((a) => a.id !== assetId);
        writeIdList(
          DEMO_DELETED_KEY,
          next.map((a) => a.id)
        );
        return next;
      });
      if (target) setAssets((prev) => [target, ...prev]);
      return;
    }
    if (workspaceId) {
      await fetch(`/api/assets/${assetId}/restore`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId }),
      });
      await loadLiveProject();
    }
  };

  const handleCreateProject = () => {
    setNewProjectOpen(true);
  };

  const handleConfirmCreateProject = async (name: string) => {
    if (!name) return;
    if (isLiveUuid && workspaceId) {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, name }),
      });
      if (res.ok) {
        const data = (await res.json()) as { project: { id: string } };
        router.push(`/projects/${data.project.id}?workspaceId=${workspaceId}`);
      }
      return;
    }
    const id = `demo-${Date.now()}`;
    setProjectsList((prev) => [...prev, { id, name }]);
    setProject((prev) => ({ ...prev, id, name }));
  };

  const handleSignOut = async () => {
    await authClient.signOut();
    router.push("/login");
  };

  const handleResetFilters = () => {
    setShowDeleted(false);
    setSelectedFolderId(null);
    setStatusFilter("all");
    setSearchQuery("");
  };

  const handleCreateFolder = async (folderName: string) => {
    if (isLiveUuid && workspaceId) {
      const res = await fetch(`/api/projects/${projectId}/folders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          name: folderName,
          parentId: selectedFolderId,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? `Failed to create folder (${res.status})`);
      }
      await loadLiveProject();
      return;
    }

    setProject((prev) => ({
      ...prev,
      folders: [
        ...prev.folders,
        { id: `folder-${Date.now()}`, name: folderName, assetCount: 0 },
      ],
    }));
  };

  const notifications: ActivityNotification[] = useMemo(() => {
    const items: ActivityNotification[] = [];
    for (const asset of assets.slice(0, 5)) {
      const href =
        isLiveUuid && workspaceId
          ? `/review/${asset.id}?workspaceId=${encodeURIComponent(workspaceId)}`
          : `/review/${asset.id}`;
      if (asset.commentCount > 0) {
        items.push({
          id: `notif-cmt-${asset.id}`,
          actor: asset.uploadedBy,
          action: "has",
          highlight: `${asset.commentCount} ${asset.commentCount === 1 ? "comment" : "comments"}`,
          clipTitle: asset.title,
          timeLabel: asset.createdAtLabel,
          href,
        });
      } else {
        items.push({
          id: `notif-up-${asset.id}`,
          actor: asset.uploadedBy,
          action: "uploaded clip",
          clipTitle: asset.title,
          timeLabel: asset.createdAtLabel,
          href,
        });
      }
    }
    return items.slice(0, 4);
  }, [assets, isLiveUuid, workspaceId]);

  const activeUploads = useMemo(
    () =>
      uploadQueue.filter(
        (u) => u.status === "probing" || u.status === "uploading"
      ),
    [uploadQueue]
  );
  const activeUploadPct =
    activeUploads.length > 0
      ? Math.round(
          activeUploads.reduce((sum, u) => sum + u.progressPct, 0) /
            activeUploads.length
        )
      : null;
  const activeUploadEta = activeUploads[0]?.etaLabel ?? null;

  return (
    <div className="flex h-screen overflow-hidden bg-canvas">
      <GlobalIconRail
        notifications={notifications}
        uploadedItems={[
          ...uploadQueue
            .filter((q) => q.status !== "done")
            .map((q) => ({
              id: `q-${q.id}`,
              title: q.filename,
              status: (q.status === "error" ? "error" : "uploading") as
                | "uploading"
                | "error",
              progress: q.progressPct,
              meta:
                q.status === "error"
                  ? q.error ?? "Upload failed"
                  : q.etaLabel ?? "Uploading…",
            })),
          ...assets.map((a) => ({
            id: a.id,
            title: a.title,
            status: "completed" as const,
            meta: a.createdAtLabel,
            href:
              isLiveUuid && workspaceId
                ? `/review/${a.id}?workspaceId=${workspaceId}`
                : `/review/${a.id}`,
          })),
        ]}
        activeUploadPct={activeUploadPct}
        activeUploadEta={activeUploadEta}
        userName={currentUser?.name ?? null}
        onEditDisplayName={isLiveUuid ? () => setEditNameOpen(true) : undefined}
        onGoHome={() => {
          setShowDeleted(false);
          setShowShareLinks(false);
          setSelectedFolderId(null);
          setStatusFilter("all");
          setSearchQuery("");
        }}
        onFocusSearch={() => searchInputRef.current?.focus()}
        onUploadClip={() => {
          setVersionTargetAsset(null);
          fileInputRef.current?.click();
        }}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onSignOut={() => void handleSignOut()}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
      <TopBar
        projectName={project.name}
        projects={projectsList}
        currentProjectId={project.id}
        folderName={
          showShareLinks
            ? "Share Links"
            : showDeleted
              ? "Recently Deleted"
              : activeFolder?.name ?? null
        }
        sidebarOpen={sidebarOpen}
        searchQuery={searchQuery}
        statusFilter={statusFilter}
        sortBy={sortBy}
        appearance={appearance}
        visibleFields={visibleFields}
        notifications={notifications}
        userName={currentUser?.name ?? null}
        shortcutsOpen={shortcutsOpen}
        onShortcutsOpenChange={setShortcutsOpen}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        onAppearanceChange={setAppearance}
        onVisibleFieldsChange={setVisibleFields}
        onSelectProject={(id) => {
          if (isLiveUuid && workspaceId) {
            router.push(`/projects/${id}?workspaceId=${workspaceId}`);
          } else {
            const matched = projectsList.find((p) => p.id === id);
            if (matched) setProject((prev) => ({ ...prev, id, name: matched.name }));
          }
        }}
        onCreateProject={() => void handleCreateProject()}
        onEditDisplayName={isLiveUuid ? () => setEditNameOpen(true) : undefined}
        onSignOut={() => void handleSignOut()}
        onSearchChange={setSearchQuery}
        onStatusFilterChange={setStatusFilter}
        onSortChange={setSortBy}
        onOpenUploadModal={() => {
          setVersionTargetAsset(null);
          fileInputRef.current?.click();
        }}
        onOpenShareModal={() => {
          setShareTarget(null);
          setShareOpen(true);
        }}
        searchInputRef={searchInputRef}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <ProjectSidebar
          project={project}
          open={sidebarOpen}
          widthPx={sidebarWidth}
          onWidthChange={setSidebarWidth}
          selectedFolderId={selectedFolderId}
          showDeleted={showDeleted}
          showShareLinks={showShareLinks}
          shareLinkCount={shareLinksList.filter((l) => !l.revokedAt).length}
          storageUsedBytes={
            storageQuotaInfo.usedBytes !== null
              ? storageQuotaInfo.usedBytes
              : assets.reduce((acc, asset) => {
                  const active =
                    asset.versions.find((v) => v.id === asset.activeVersionId) ??
                    asset.versions[0];
                  return acc + (active?.sizeBytes ?? 0);
                }, 0)
          }
          storageQuotaBytes={storageQuotaInfo.limitBytes}
          memberCount={Math.max(1, teamMembers.length)}
          projects={projectsList}
          workspaces={workspacesList}
          currentWorkspaceId={workspaceId}
          onSelectProject={(id) => {
            if (isLiveUuid && workspaceId) {
              router.push(`/projects/${id}?workspaceId=${workspaceId}`);
            } else {
              const matched = projectsList.find((p) => p.id === id);
              if (matched)
                setProject((prev) => ({ ...prev, id, name: matched.name }));
            }
          }}
          onCreateProject={() => void handleCreateProject()}
          onRenameProject={
            isLiveUuid && workspaceId ? () => setRenameProjectOpen(true) : undefined
          }
          onDeleteProject={
            isLiveUuid && workspaceId && projectsList.length > 1
              ? async () => {
                  const res = await fetch(
                    `/api/projects/${encodeURIComponent(projectId)}?workspaceId=${encodeURIComponent(workspaceId)}`,
                    { method: "DELETE" }
                  );
                  if (!res.ok) return;
                  const data = (await res.json()) as {
                    fallbackProjectId?: string | null;
                  };
                  setProjectsList((prev) =>
                    prev.filter((p) => p.id !== projectId)
                  );
                  if (data.fallbackProjectId) {
                    router.push(
                      `/projects/${data.fallbackProjectId}?workspaceId=${workspaceId}`
                    );
                  } else {
                    router.push("/");
                  }
                }
              : undefined
          }
          onSelectWorkspace={async (nextWsId) => {
            if (nextWsId === workspaceId) return;
            const res = await fetch(
              `/api/projects?workspaceId=${encodeURIComponent(nextWsId)}`
            );
            if (!res.ok) return;
            const data = (await res.json()) as {
              projects?: Array<{ id: string }>;
            };
            const firstProjId = data.projects?.[0]?.id;
            if (firstProjId) {
              router.push(`/projects/${firstProjId}?workspaceId=${nextWsId}`);
            }
          }}
          onOpenTeamModal={
            isLiveUuid && workspaceId ? () => setTeamModalOpen(true) : undefined
          }
          onSelectFolder={(folderId) => {
            setShowDeleted(false);
            setShowShareLinks(false);
            setSelectedFolderId(folderId);
          }}
          onSelectDeleted={() => {
            setShowShareLinks(false);
            setShowDeleted(true);
          }}
          onSelectShareLinks={() => {
            setShowDeleted(false);
            setShowShareLinks(true);
          }}
          onOpenShareModal={() => {
          setShareTarget(null);
          setShareOpen(true);
        }}
          onCreateFolder={() => setNewFolderOpen(true)}
        />

        <main
          onContextMenu={(e) => {
            if (
              showShareLinks ||
              (e.target instanceof HTMLElement &&
                (e.target.tagName === "INPUT" ||
                  e.target.tagName === "TEXTAREA"))
            ) {
              return;
            }
            e.preventDefault();
            setContextMenu({ x: e.clientX, y: e.clientY });
          }}
          className="flex min-w-0 flex-1 flex-col overflow-hidden"
        >
          {showShareLinks ? (
            <ShareLinksPanel
              links={shareLinksList}
              onCreateNew={() => setShareOpen(true)}
              onRevoke={(linkId) => void handleRevokeShareLink(linkId)}
            />
          ) : (
            <AssetGrid
            assets={filteredAssets}
            uploadingItems={uploadQueue}
            selectedIds={selectedIds}
            deletingIds={deletingIds}
            workspaceId={isLiveUuid ? workspaceId : null}
            folders={project.folders}
            isDeletedView={showDeleted}
            appearance={appearance}
            visibleFields={visibleFields}
            onCardContextMenu={(asset, pos) => {
              setContextMenu(null);
              setCardContextMenu({ asset, x: pos.x, y: pos.y });
            }}
            isLoading={isLoading}
            errorMessage={errorMessage}
            emptyTitle={
              showDeleted
                ? "Recently Deleted is empty"
                : isLiveUuid && assets.length === 0
                  ? "No clips in this deck yet"
                  : "No matching clips"
            }
            emptyDescription={
              showDeleted
                ? "Soft-deleted clips stay here for 30 days before automated cleanup."
                : isLiveUuid && assets.length === 0
                  ? "Right-click anywhere or click Upload to drop your first faststart H.264 .mp4 clip."
                  : "Try clearing your search or status filter."
            }
            onToggleSelect={handleToggleSelect}
            onToggleSelectAll={handleToggleSelectAll}
            onClearSelection={() => setSelectedIds(new Set())}
            onStatusChange={(id, next) => void handleStatusChange(id, next)}
            onBulkStatusChange={(ids, next) =>
              void handleBulkStatusChange(ids, next)
            }
            onBulkShare={(ids) => {
              setShareTarget(
                ids.length > 0
                  ? {
                      assetIds: ids,
                      label:
                        ids.length === 1
                          ? assets.find((a) => a.id === ids[0])?.title ??
                            "Selected Clip"
                          : `${ids.length} Selected Clips`,
                    }
                  : null
              );
              setShareOpen(true);
            }}
            onBulkDelete={(ids) => void handleBulkDeleteAssets(ids)}
            onBulkPermanentDelete={(ids) =>
              void handleBulkPermanentDeleteAssets(ids)
            }
            onBulkRestore={(ids) => void handleBulkRestoreAssets(ids)}
            onCreateShareLink={(asset) => {
              setShareTarget({ assetIds: [asset.id], label: asset.title });
              setShareOpen(true);
            }}
            onDownloadAsset={(a) => void handleDownloadAsset(a)}
            onDuplicateAsset={handleDuplicateAsset}
            onRenameAsset={(a) => void handleRenameAsset(a)}
            onMoveAsset={(id, fId) => void handleMoveAsset(id, fId)}
            onUploadNewVersion={(a) => {
              setVersionTargetAsset(a);
              fileInputRef.current?.click();
            }}
            onDeleteAsset={(id) => void handleDeleteAsset(id)}
            onPermanentDeleteAsset={(id) =>
              void handleBulkPermanentDeleteAssets([id])
            }
            onRestoreAsset={(id) => void handleRestoreAsset(id)}
            onResetFilters={
              showDeleted ||
              selectedFolderId !== null ||
              statusFilter !== "all" ||
              searchQuery !== ""
                ? handleResetFilters
                : undefined
            }
          />
          )}
        </main>
      </div>

      {/* Hidden native File Explorer pickers — auto-start background upload immediately */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,.mp4"
        multiple={!versionTargetAsset}
        aria-label="Choose video clip to upload"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          const target = versionTargetAsset;
          setVersionTargetAsset(null);
          for (const f of files) {
            void startBackgroundUpload(f, target);
          }
        }}
        className="hidden"
      />
      <input
        ref={folderInputRef}
        type="file"
        accept="video/mp4,.mp4"
        multiple
        aria-label="Choose folder to upload"
        {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []).filter((f) =>
            f.name.toLowerCase().endsWith(".mp4")
          );
          e.target.value = "";
          for (const f of files) {
            void startBackgroundUpload(f, null);
          }
        }}
        className="hidden"
      />

      <AssetContextMenu
        state={cardContextMenu}
        reviewHref={
          cardContextMenu
            ? isLiveUuid && workspaceId
              ? `/review/${cardContextMenu.asset.id}?workspaceId=${workspaceId}`
              : `/review/${cardContextMenu.asset.id}`
            : "/"
        }
        onClose={() => setCardContextMenu(null)}
        onCreateShareLink={(asset) => {
          setShareTarget({ assetIds: [asset.id], label: asset.title });
          setShareOpen(true);
        }}
        onDownload={(a) => void handleDownloadAsset(a)}
        onUploadNewVersion={(a) => {
          setVersionTargetAsset(a);
          fileInputRef.current?.click();
        }}
        onDuplicate={handleDuplicateAsset}
        onRename={(a) => void handleRenameAsset(a)}
        onDelete={(id) => void handleDeleteAsset(id)}
      />

      <CanvasContextMenu
        position={contextMenu}
        onClose={() => setContextMenu(null)}
        onUploadAsset={() => {
          setVersionTargetAsset(null);
          fileInputRef.current?.click();
        }}
        onUploadFolder={() => {
          setVersionTargetAsset(null);
          folderInputRef.current?.click();
        }}
        onNewFolder={() => setNewFolderOpen(true)}
      />

      <NewFolderDialog
        open={newFolderOpen}
        onOpenChange={setNewFolderOpen}
        onCreateFolder={handleCreateFolder}
      />

      <PromptDialog
        open={newProjectOpen}
        onOpenChange={setNewProjectOpen}
        title="Create New Project"
        description="Organize your review clips, versions, and share links into a dedicated project."
        placeholder="e.g. Q4 Brand Campaign"
        confirmLabel="Create Project"
        onConfirm={(name) => void handleConfirmCreateProject(name)}
      />

      <PromptDialog
        open={editNameOpen}
        onOpenChange={setEditNameOpen}
        title="Edit Display Name"
        description="This name appears on all your comments, replies, and workspace team lists."
        placeholder="e.g. Alex Rivera"
        initialValue={currentUser?.name ?? ""}
        confirmLabel="Save Name"
        onConfirm={async (nextName) => {
          const trimmed = nextName.trim();
          if (!trimmed || trimmed.includes("@") || trimmed.length < 2) return;
          const res = await fetch("/api/profile", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: trimmed }),
          });
          if (!res.ok) return;
          const data = (await res.json()) as {
            user?: { id: string; name: string; email: string };
          };
          if (data.user) {
            setCurrentUser(data.user);
            setTeamMembers((prev) =>
              prev.map((m) =>
                m.userId === data.user!.id ? { ...m, name: data.user!.name } : m
              )
            );
          }
        }}
      />

      <PromptDialog
        open={renameProjectOpen}
        onOpenChange={setRenameProjectOpen}
        title="Rename Project"
        placeholder="Enter project name"
        initialValue={project.name}
        confirmLabel="Save Name"
        onConfirm={async (nextName) => {
          const trimmed = nextName.trim();
          if (!trimmed || !isLiveUuid || !workspaceId) return;
          const res = await fetch(
            `/api/projects/${encodeURIComponent(projectId)}`,
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ workspaceId, name: trimmed }),
            }
          );
          if (!res.ok) return;
          setProject((prev) => ({ ...prev, name: trimmed }));
          setProjectsList((prev) =>
            prev.map((p) => (p.id === projectId ? { ...p, name: trimmed } : p))
          );
        }}
      />

      <PromptDialog
        open={renameTargetAsset !== null}
        onOpenChange={(open) => {
          if (!open) setRenameTargetAsset(null);
        }}
        title="Rename Clip"
        placeholder="Enter clip name"
        initialValue={renameTargetAsset?.title ?? ""}
        confirmLabel="Rename"
        onConfirm={(nextTitle) => void handleConfirmRenameAsset(nextTitle)}
      />

      <UploadQueueDrawer
        items={uploadQueue}
        onDismiss={(id) =>
          setUploadQueue((prev) => prev.filter((item) => item.id !== id))
        }
        onClearDone={() =>
          setUploadQueue((prev) => prev.filter((item) => item.status !== "done"))
        }
      />

      <TeamMembersModal
        open={teamModalOpen}
        onOpenChange={setTeamModalOpen}
        workspaceName={
          workspacesList.find((w) => w.id === workspaceId)?.name ??
          "Your Workspace"
        }
        members={teamMembers}
        myRole={myWorkspaceRole}
        invitePath={workspaceInvitePath}
        onAddMember={async (email) => {
          if (!workspaceId) return "No active workspace.";
          const res = await fetch(
            `/api/workspaces/${encodeURIComponent(workspaceId)}/members`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ email }),
            }
          );
          const data = (await res.json().catch(() => ({}))) as {
            member?: WorkspaceMemberInfo;
            error?: string;
          };
          if (!res.ok) {
            return data.error ?? "Could not add editor.";
          }
          if (data.member) {
            setTeamMembers((prev) =>
              prev.some((m) => m.userId === data.member!.userId)
                ? prev
                : [...prev, data.member!]
            );
          }
          return null;
        }}
        onRemoveMember={async (userId) => {
          if (!workspaceId) return;
          const res = await fetch(
            `/api/workspaces/${encodeURIComponent(workspaceId)}/members?userId=${encodeURIComponent(userId)}`,
            { method: "DELETE" }
          );
          if (res.ok) {
            setTeamMembers((prev) => prev.filter((m) => m.userId !== userId));
          }
        }}
      />

      <ShareModal
        open={shareOpen}
        onOpenChange={(open) => {
          setShareOpen(open);
          if (!open) setShareTarget(null);
        }}
        projectName={shareTarget?.label ?? project.name}
        workspaceId={isLiveUuid ? workspaceId : null}
        projectId={isLiveUuid ? projectId : null}
        assetIds={shareTarget?.assetIds ?? null}
        onCreated={(created) => {
          setShareLinksList((prev) => [
            {
              id: created.id,
              label: shareTarget
                ? shareTarget.label
                : `${project.name} Review`,
              scopeType: shareTarget ? "assets" : "project",
              hasPassword: created.hasPassword,
              allowComments: created.allowComments,
              allowDownloads: created.allowDownloads,
              expiresAt: created.expiresAt,
              revokedAt: null,
              createdAt: "Just now",
              shareUrl: created.shareUrl,
            },
            ...prev,
          ]);
        }}
      />
      </div>
    </div>
  );
}

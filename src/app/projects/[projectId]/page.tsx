"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import {
  MOCK_ASSETS,
  MOCK_PROJECT,
  type MockAsset,
  type MockProject,
  type ReviewStatus,
} from "@/lib/mock/data";
import { AssetGrid } from "@/components/grid/AssetGrid";
import {
  CanvasContextMenu,
  NewFolderDialog,
  type ContextMenuPosition,
} from "@/components/grid/CanvasContextMenu";
import { ShareModal } from "@/components/share/ShareModal";
import { ProjectSidebar } from "@/components/shell/ProjectSidebar";
import { TopBar } from "@/components/shell/TopBar";
import { UploadModal } from "@/components/upload/UploadModal";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  const searchParams = useSearchParams();
  const projectId = params.projectId;
  const isLiveUuid = UUID_RE.test(projectId);
  const workspaceIdFromUrl = searchParams.get("workspaceId");

  const [workspaceId, setWorkspaceId] = useState<string | null>(
    workspaceIdFromUrl
  );
  const [project, setProject] = useState<MockProject>(MOCK_PROJECT);
  const [assets, setAssets] = useState<MockAsset[]>(
    isLiveUuid ? [] : MOCK_ASSETS
  );
  const [isLoading, setIsLoading] = useState(isLiveUuid);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [showDeleted, setShowDeleted] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ReviewStatus | "all">("all");
  const [sortBy, setSortBy] = useState<"newest" | "title" | "comments">(
    "newest"
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [shareOpen, setShareOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFolderMode, setUploadFolderMode] = useState(false);
  const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuPosition | null>(
    null
  );

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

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

      const matchedProject = projData.projects?.find((p) => p.id === projectId);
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
                videoUrl: "",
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

  useEffect(() => {
    void loadLiveProject();
  }, [loadLiveProject]);

  const activeFolder =
    project.folders.find((f) => f.id === selectedFolderId) ?? null;

  const filteredAssets = useMemo(() => {
    if (!isLiveUuid && showDeleted) return [];
    const q = searchQuery.trim().toLowerCase();

    const list = assets.filter((asset) => {
      if (selectedFolderId && asset.folderId !== selectedFolderId) return false;
      if (statusFilter !== "all" && asset.reviewStatus !== statusFilter) {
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
  }, [
    isLiveUuid,
    assets,
    selectedFolderId,
    showDeleted,
    searchQuery,
    statusFilter,
    sortBy,
  ]);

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

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-canvas">
      <TopBar
        projectName={project.name}
        folderName={
          showDeleted ? "Recently Deleted" : activeFolder?.name ?? null
        }
        sidebarOpen={sidebarOpen}
        searchQuery={searchQuery}
        statusFilter={statusFilter}
        sortBy={sortBy}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        onSearchChange={setSearchQuery}
        onStatusFilterChange={setStatusFilter}
        onSortChange={setSortBy}
        onOpenUploadModal={() => {
          setUploadFolderMode(false);
          fileInputRef.current?.click();
        }}
        onOpenShareModal={() => setShareOpen(true)}
        searchInputRef={searchInputRef}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <ProjectSidebar
          project={project}
          open={sidebarOpen}
          selectedFolderId={selectedFolderId}
          showDeleted={showDeleted}
          onSelectFolder={(folderId) => {
            setShowDeleted(false);
            setSelectedFolderId(folderId);
          }}
          onSelectDeleted={() => setShowDeleted(true)}
          onOpenShareModal={() => setShareOpen(true)}
        />

        <main
          onContextMenu={(e) => {
            if (
              e.target instanceof HTMLElement &&
              (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")
            ) {
              return;
            }
            e.preventDefault();
            setContextMenu({ x: e.clientX, y: e.clientY });
          }}
          className="flex min-w-0 flex-1 flex-col overflow-hidden"
        >
          <AssetGrid
            assets={filteredAssets}
            selectedIds={selectedIds}
            workspaceId={isLiveUuid ? workspaceId : null}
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
                  ? "Click Upload in the top right to upload your first faststart H.264 .mp4 clip."
                  : "Try clearing your search or status filter."
            }
            onToggleSelect={handleToggleSelect}
            onToggleSelectAll={handleToggleSelectAll}
            onStatusChange={(id, next) => void handleStatusChange(id, next)}
            onResetFilters={
              showDeleted ||
              selectedFolderId !== null ||
              statusFilter !== "all" ||
              searchQuery !== ""
                ? handleResetFilters
                : undefined
            }
          />
        </main>
      </div>

      {/* Hidden native File Explorer pickers triggered directly by Upload Clip / Upload Folder */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,.mp4"
        aria-label="Choose video clip to upload"
        onChange={(e) => {
          const picked = e.target.files?.[0] ?? null;
          e.target.value = "";
          if (!picked) return;
          setUploadFolderMode(false);
          setPendingUploadFile(picked);
          setUploadOpen(true);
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
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          const firstMp4 =
            files.find((f) => f.name.toLowerCase().endsWith(".mp4")) ??
            files[0] ??
            null;
          if (!firstMp4) return;
          setUploadFolderMode(true);
          setPendingUploadFile(firstMp4);
          setUploadOpen(true);
        }}
        className="hidden"
      />

      <CanvasContextMenu
        position={contextMenu}
        onClose={() => setContextMenu(null)}
        onUploadAsset={() => {
          setUploadFolderMode(false);
          fileInputRef.current?.click();
        }}
        onUploadFolder={() => {
          setUploadFolderMode(true);
          folderInputRef.current?.click();
        }}
        onNewFolder={() => setNewFolderOpen(true)}
      />

      <NewFolderDialog
        open={newFolderOpen}
        onOpenChange={setNewFolderOpen}
        onCreateFolder={handleCreateFolder}
      />

      <UploadModal
        open={uploadOpen}
        onOpenChange={(next) => {
          setUploadOpen(next);
          if (!next) setPendingUploadFile(null);
        }}
        workspaceId={isLiveUuid ? workspaceId : null}
        projectId={projectId}
        folderId={selectedFolderId}
        folderMode={uploadFolderMode}
        initialFile={pendingUploadFile}
        onUploaded={() => void loadLiveProject()}
      />

      <ShareModal
        open={shareOpen}
        onOpenChange={setShareOpen}
        projectName={project.name}
        workspaceId={isLiveUuid ? workspaceId : null}
        projectId={isLiveUuid ? projectId : null}
      />
    </div>
  );
}

"use client";

import { useMemo, useRef, useState } from "react";
import {
  MOCK_ASSETS,
  MOCK_PROJECT,
  type MockAsset,
  type ReviewStatus,
} from "@/lib/mock/data";
import { AssetGrid } from "@/components/grid/AssetGrid";
import { ShareModal } from "@/components/share/ShareModal";
import { ProjectSidebar } from "@/components/shell/ProjectSidebar";
import { TopBar } from "@/components/shell/TopBar";

export default function ProjectPage() {
  const [assets, setAssets] = useState<MockAsset[]>(MOCK_ASSETS);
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

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const activeFolder =
    MOCK_PROJECT.folders.find((f) => f.id === selectedFolderId) ?? null;

  const filteredAssets = useMemo(() => {
    if (showDeleted) return [];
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
  }, [assets, selectedFolderId, showDeleted, searchQuery, statusFilter, sortBy]);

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

  const handleStatusChange = (id: string, nextStatus: ReviewStatus) => {
    setAssets((prev) =>
      prev.map((a) =>
        a.id === id ? { ...a, reviewStatus: nextStatus } : a
      )
    );
  };

  const handleResetFilters = () => {
    setShowDeleted(false);
    setSelectedFolderId(null);
    setStatusFilter("all");
    setSearchQuery("");
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-canvas">
      <TopBar
        projectName={MOCK_PROJECT.name}
        folderName={showDeleted ? "Recently Deleted" : activeFolder?.name ?? null}
        sidebarOpen={sidebarOpen}
        searchQuery={searchQuery}
        statusFilter={statusFilter}
        sortBy={sortBy}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        onSearchChange={setSearchQuery}
        onStatusFilterChange={setStatusFilter}
        onSortChange={setSortBy}
        onOpenShareModal={() => setShareOpen(true)}
        searchInputRef={searchInputRef}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <ProjectSidebar
          project={MOCK_PROJECT}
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

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <AssetGrid
            assets={filteredAssets}
            selectedIds={selectedIds}
            emptyTitle={
              showDeleted ? "Recently Deleted is empty" : "No matching clips"
            }
            emptyDescription={
              showDeleted
                ? "Soft-deleted clips stay here for 30 days before automated cleanup."
                : "Try clearing your search or status filter."
            }
            onToggleSelect={handleToggleSelect}
            onToggleSelectAll={handleToggleSelectAll}
            onStatusChange={handleStatusChange}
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

      <ShareModal
        open={shareOpen}
        onOpenChange={setShareOpen}
        projectName={MOCK_PROJECT.name}
      />
    </div>
  );
}

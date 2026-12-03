import type { AnnotationPayload } from "@/lib/schemas/annotation";

export type ReviewStatus =
  | "needs_review"
  | "in_progress"
  | "revisions"
  | "approved";

export interface MockAssetVersion {
  id: string;
  versionNumber: number;
  videoUrl: string;
  proxyUrl?: string | null;
  posterUrl: string;
  spriteUrl: string;
  sizeBytes: number;
  durationMs: number;
  fpsNum: number;
  fpsDen: number;
  isVfr: boolean;
  dropFrame: boolean;
  width: number;
  height: number;
  uploadedBy: string;
  createdAt: string;
}

export interface MockComment {
  id: string;
  assetVersionId: string;
  parentId: string | null;
  authorName: string;
  authorInitials: string;
  isGuest: boolean;
  timecodeMs: number | null;
  frameNumber: number | null;
  body: string;
  annotationJson: AnnotationPayload | null;
  isResolved: boolean;
  createdAt: string;
}

export interface MockAsset {
  id: string;
  projectId: string;
  folderId: string | null;
  title: string;
  reviewStatus: ReviewStatus;
  activeVersionId: string;
  versions: MockAssetVersion[];
  commentCount: number;
  uploadedBy: string;
  createdAtLabel: string;
}

export interface MockFolder {
  id: string;
  name: string;
  assetCount: number;
}

export interface MockProject {
  id: string;
  name: string;
  memberCount: number;
  totalSizeBytes: number;
  folders: MockFolder[];
}

export const MOCK_PROJECT: MockProject = {
  id: "mythos-feedback",
  name: "Feedback for Mythos Aagaman",
  memberCount: 2,
  totalSizeBytes: 6_520_000_000,
  folders: [
    { id: "folder-reels", name: "9x16 Reels", assetCount: 6 },
    { id: "folder-landscape", name: "16x9 Masters", assetCount: 2 },
  ],
};

export const MOCK_ASSETS: MockAsset[] = [
  {
    id: "asset-ben-finn",
    projectId: "mythos-feedback",
    folderId: "folder-reels",
    title: "Ben & Finn.TDB.MythosAagaman.v2.mp4",
    reviewStatus: "needs_review",
    activeVersionId: "ver-ben-v2",
    commentCount: 3,
    uploadedBy: "Aagaman Mythos",
    createdAtLabel: "Dec 2",
    versions: [
      {
        id: "ver-ben-v2",
        versionNumber: 2,
        videoUrl: "/fixtures/sample-9x16.mp4",
        posterUrl: "/fixtures/poster-9x16.webp",
        spriteUrl: "/fixtures/sprite-9x16-10x2.webp",
        sizeBytes: 412_000_000,
        durationMs: 3000,
        fpsNum: 30,
        fpsDen: 1,
        isVfr: false,
        dropFrame: false,
        width: 360,
        height: 640,
        uploadedBy: "Aagaman Mythos",
        createdAt: "Dec 2, 09:10",
      },
      {
        id: "ver-ben-v1",
        versionNumber: 1,
        videoUrl: "/fixtures/sample-9x16.mp4",
        posterUrl: "/fixtures/poster-9x16.webp",
        spriteUrl: "/fixtures/sprite-9x16-10x2.webp",
        sizeBytes: 398_000_000,
        durationMs: 3000,
        fpsNum: 30,
        fpsDen: 1,
        isVfr: false,
        dropFrame: false,
        width: 360,
        height: 640,
        uploadedBy: "Aagaman Mythos",
        createdAt: "Nov 30, 18:40",
      },
    ],
  },
  {
    id: "asset-emma-willow",
    projectId: "mythos-feedback",
    folderId: "folder-reels",
    title: "[49.1] Emma & Willow.TDB.Mythos.mp4",
    reviewStatus: "needs_review",
    activeVersionId: "ver-emma-v1",
    commentCount: 2,
    uploadedBy: "Aagaman Mythos",
    createdAtLabel: "Dec 1",
    versions: [
      {
        id: "ver-emma-v1",
        versionNumber: 1,
        videoUrl: "/fixtures/sample-9x16.mp4",
        posterUrl: "/fixtures/poster-9x16.webp",
        spriteUrl: "/fixtures/sprite-9x16-10x2.webp",
        sizeBytes: 685_000_000,
        durationMs: 3000,
        fpsNum: 30000,
        fpsDen: 1001,
        isVfr: false,
        dropFrame: true,
        width: 360,
        height: 640,
        uploadedBy: "Aagaman Mythos",
        createdAt: "Dec 1, 14:22",
      },
    ],
  },
  {
    id: "asset-lisa-lola",
    projectId: "mythos-feedback",
    folderId: "folder-landscape",
    title: "[48.10] Lisa & Lola — 16x9 Cut.mp4",
    reviewStatus: "revisions",
    activeVersionId: "ver-lisa-v2",
    commentCount: 11,
    uploadedBy: "Aagaman Mythos",
    createdAtLabel: "Nov 30",
    versions: [
      {
        id: "ver-lisa-v2",
        versionNumber: 2,
        videoUrl: "/fixtures/sample-16x9.mp4",
        posterUrl: "/fixtures/poster-16x9.webp",
        spriteUrl: "/fixtures/sprite-10x2.webp",
        sizeBytes: 840_000_000,
        durationMs: 3000,
        fpsNum: 30,
        fpsDen: 1,
        isVfr: false,
        dropFrame: false,
        width: 640,
        height: 360,
        uploadedBy: "Aagaman Mythos",
        createdAt: "Nov 30, 16:05",
      },
      {
        id: "ver-lisa-v1",
        versionNumber: 1,
        videoUrl: "/fixtures/sample-16x9.mp4",
        posterUrl: "/fixtures/poster-16x9.webp",
        spriteUrl: "/fixtures/sprite-10x2.webp",
        sizeBytes: 810_000_000,
        durationMs: 3000,
        fpsNum: 30,
        fpsDen: 1,
        isVfr: false,
        dropFrame: false,
        width: 640,
        height: 360,
        uploadedBy: "Aagaman Mythos",
        createdAt: "Nov 28, 11:00",
      },
    ],
  },
  {
    id: "asset-mia-archie",
    projectId: "mythos-feedback",
    folderId: "folder-reels",
    title: "[49.12] Mia & Archie.TDB.Mythos.mp4",
    reviewStatus: "revisions",
    activeVersionId: "ver-mia-v1",
    commentCount: 7,
    uploadedBy: "Aagaman Mythos",
    createdAtLabel: "Nov 30",
    versions: [
      {
        id: "ver-mia-v1",
        versionNumber: 1,
        videoUrl: "/fixtures/sample-9x16.mp4",
        posterUrl: "/fixtures/poster-9x16.webp",
        spriteUrl: "/fixtures/sprite-9x16-10x2.webp",
        sizeBytes: 512_000_000,
        durationMs: 3000,
        fpsNum: 30,
        fpsDen: 1,
        isVfr: false,
        dropFrame: false,
        width: 360,
        height: 640,
        uploadedBy: "Aagaman Mythos",
        createdAt: "Nov 30, 12:00",
      },
    ],
  },
  {
    id: "asset-harold-margaret",
    projectId: "mythos-feedback",
    folderId: "folder-landscape",
    title: "[48.8] Harold & Margaret Master.mp4",
    reviewStatus: "approved",
    activeVersionId: "ver-harold-v1",
    commentCount: 0,
    uploadedBy: "Aagaman Mythos",
    createdAtLabel: "Nov 29",
    versions: [
      {
        id: "ver-harold-v1",
        versionNumber: 1,
        videoUrl: "/fixtures/sample-16x9.mp4",
        posterUrl: "/fixtures/poster-16x9.webp",
        spriteUrl: "/fixtures/sprite-10x2.webp",
        sizeBytes: 790_000_000,
        durationMs: 3000,
        fpsNum: 24000,
        fpsDen: 1001,
        isVfr: false,
        dropFrame: false,
        width: 640,
        height: 360,
        uploadedBy: "Aagaman Mythos",
        createdAt: "Nov 29, 09:15",
      },
    ],
  },
  {
    id: "asset-phil-scout",
    projectId: "mythos-feedback",
    folderId: "folder-reels",
    title: "Phil & Scout.TDB.MythosAagaman.mp4",
    reviewStatus: "in_progress",
    activeVersionId: "ver-phil-v1",
    commentCount: 4,
    uploadedBy: "Aagaman Mythos",
    createdAtLabel: "Nov 28",
    versions: [
      {
        id: "ver-phil-v1",
        versionNumber: 1,
        videoUrl: "/fixtures/sample-9x16.mp4",
        posterUrl: "/fixtures/poster-9x16.webp",
        spriteUrl: "/fixtures/sprite-9x16-10x2.webp",
        sizeBytes: 345_000_000,
        durationMs: 3000,
        fpsNum: 30,
        fpsDen: 1,
        isVfr: true,
        dropFrame: false,
        width: 360,
        height: 640,
        uploadedBy: "Aagaman Mythos",
        createdAt: "Nov 28, 17:30",
      },
    ],
  },
  {
    id: "asset-olivia",
    projectId: "mythos-feedback",
    folderId: "folder-reels",
    title: "oliviah2.TDB.mythosaagaman.mp4",
    reviewStatus: "approved",
    activeVersionId: "ver-olivia-v1",
    commentCount: 1,
    uploadedBy: "Aagaman Mythos",
    createdAtLabel: "Nov 27",
    versions: [
      {
        id: "ver-olivia-v1",
        versionNumber: 1,
        videoUrl: "/fixtures/sample-9x16.mp4",
        posterUrl: "/fixtures/poster-9x16.webp",
        spriteUrl: "/fixtures/sprite-9x16-10x2.webp",
        sizeBytes: 420_000_000,
        durationMs: 3000,
        fpsNum: 30,
        fpsDen: 1,
        isVfr: false,
        dropFrame: false,
        width: 360,
        height: 640,
        uploadedBy: "Aagaman Mythos",
        createdAt: "Nov 27, 15:10",
      },
    ],
  },
  {
    id: "asset-rachel-david",
    projectId: "mythos-feedback",
    folderId: "folder-reels",
    title: "[48.2] Rachel, David & Charlie.mp4",
    reviewStatus: "approved",
    activeVersionId: "ver-rachel-v2",
    commentCount: 2,
    uploadedBy: "Aagaman Mythos",
    createdAtLabel: "Nov 26",
    versions: [
      {
        id: "ver-rachel-v2",
        versionNumber: 2,
        videoUrl: "/fixtures/sample-9x16.mp4",
        posterUrl: "/fixtures/poster-9x16.webp",
        spriteUrl: "/fixtures/sprite-9x16-10x2.webp",
        sizeBytes: 480_000_000,
        durationMs: 3000,
        fpsNum: 30,
        fpsDen: 1,
        isVfr: false,
        dropFrame: false,
        width: 360,
        height: 640,
        uploadedBy: "Aagaman Mythos",
        createdAt: "Nov 26, 20:05",
      },
    ],
  },
];

export const MOCK_COMMENTS: MockComment[] = [
  {
    id: "cmt-1",
    assetVersionId: "ver-ben-v2",
    parentId: null,
    authorName: "Client Reviewer",
    authorInitials: "CR",
    isGuest: true,
    timecodeMs: 500,
    frameNumber: 15,
    body: "Can we tighten the lower-third caption safe margin here so TikTok UI doesn't cover it?",
    annotationJson: {
      version: 1,
      shapes: [
        {
          id: "shp-demo-1",
          type: "rect",
          color: "#EF4444",
          strokeWidth: 0.006,
          x: 0.12,
          y: 0.72,
          w: 0.76,
          h: 0.16,
        },
        {
          id: "shp-demo-2",
          type: "arrow",
          color: "#F59E0B",
          strokeWidth: 0.006,
          from: [0.5, 0.56],
          to: [0.5, 0.71],
        },
      ],
    },
    isResolved: false,
    createdAt: "2h ago",
  },
  {
    id: "cmt-2",
    assetVersionId: "ver-ben-v2",
    parentId: "cmt-1",
    authorName: "Aagaman Mythos",
    authorInitials: "AM",
    isGuest: false,
    timecodeMs: null,
    frameNumber: null,
    body: "Good catch — lifting captions by 120px in v3.",
    annotationJson: null,
    isResolved: false,
    createdAt: "1h ago",
  },
  {
    id: "cmt-3",
    assetVersionId: "ver-ben-v2",
    parentId: null,
    authorName: "Aagaman Mythos",
    authorInitials: "AM",
    isGuest: false,
    timecodeMs: 1800,
    frameNumber: 54,
    body: "Audio transition smoothed out on this cut.",
    annotationJson: null,
    isResolved: true,
    createdAt: "3h ago",
  },
  {
    id: "cmt-4",
    assetVersionId: "ver-lisa-v2",
    parentId: null,
    authorName: "Client Reviewer",
    authorInitials: "CR",
    isGuest: true,
    timecodeMs: 1000,
    frameNumber: 30,
    body: "Highlight the doctor's name card slightly brighter.",
    annotationJson: {
      version: 1,
      shapes: [
        {
          id: "shp-demo-3",
          type: "ellipse",
          color: "#6366F1",
          strokeWidth: 0.005,
          cx: 0.5,
          cy: 0.5,
          rx: 0.22,
          ry: 0.18,
        },
      ],
    },
    isResolved: false,
    createdAt: "Yesterday",
  },
];

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const TB = 1024 ** 4;
  const GB = 1024 ** 3;
  const MB = 1024 ** 2;
  if (bytes >= TB) {
    const val = bytes / TB;
    return `${val % 1 < 0.01 ? Math.round(val) : val.toFixed(2)} TB`;
  }
  if (bytes >= GB) {
    const val = bytes / GB;
    return `${val % 1 < 0.01 ? Math.round(val) : val.toFixed(2)} GB`;
  }
  if (bytes >= MB) {
    return `${Math.round(bytes / MB)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

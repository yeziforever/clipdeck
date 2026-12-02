"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { MOCK_ASSETS, MOCK_COMMENTS, MOCK_PROJECT } from "@/lib/mock/data";
import { ReviewPlayer } from "@/components/player/ReviewPlayer";
import { ShareModal } from "@/components/share/ShareModal";

export default function ReviewAssetPage() {
  const params = useParams<{ assetId: string }>();
  const [shareOpen, setShareOpen] = useState(false);

  const asset = MOCK_ASSETS.find((a) => a.id === params.assetId);

  if (!asset) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-center">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-danger-bg text-danger-fg">
          <AlertCircle className="h-5 w-5" />
        </div>
        <h1 className="text-sm font-semibold text-text-primary">
          Asset not found
        </h1>
        <p className="mt-1 max-w-sm text-xs text-text-secondary">
          The requested asset does not exist or may have been moved to Recently
          Deleted.
        </p>
        <Link
          href={`/projects/${MOCK_PROJECT.id}`}
          className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-text-primary hover:bg-accent-hover"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Project
        </Link>
      </main>
    );
  }

  return (
    <>
      <ReviewPlayer
        asset={asset}
        initialComments={MOCK_COMMENTS}
        onOpenShareModal={() => setShareOpen(true)}
      />
      <ShareModal
        open={shareOpen}
        onOpenChange={setShareOpen}
        projectName={asset.title}
      />
    </>
  );
}

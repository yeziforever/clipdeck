"use client";

import { useState } from "react";
import { MOCK_ASSETS, MOCK_COMMENTS, MOCK_PROJECT } from "@/lib/mock/data";
import { ReviewPlayer } from "@/components/player/ReviewPlayer";
import { PasswordGate } from "@/components/share/PasswordGate";

const DEMO_PASSWORD = "mythos2026";

export default function GuestSharePage() {
  const [guestName, setGuestName] = useState<string | null>(null);
  const featuredAsset = MOCK_ASSETS[0]!;

  if (!guestName) {
    return (
      <PasswordGate
        projectName={MOCK_PROJECT.name}
        demoPassword={DEMO_PASSWORD}
        onUnlock={setGuestName}
      />
    );
  }

  return (
    <ReviewPlayer
      asset={featuredAsset}
      initialComments={MOCK_COMMENTS}
      guestMode
      guestName={guestName}
    />
  );
}

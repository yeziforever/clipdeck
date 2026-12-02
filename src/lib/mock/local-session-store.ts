"use client";

import type { MockAsset } from "./data";

const memoryStore = new Map<string, MockAsset>();

export function saveLocalSessionAsset(asset: MockAsset): void {
  memoryStore.set(asset.id, asset);
  try {
    window.sessionStorage.setItem(
      `clipdeck_local_asset_${asset.id}`,
      JSON.stringify(asset)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function getLocalSessionAsset(assetId: string): MockAsset | null {
  const inMem = memoryStore.get(assetId);
  if (inMem) return inMem;
  try {
    const raw = window.sessionStorage.getItem(
      `clipdeck_local_asset_${assetId}`
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MockAsset;
    memoryStore.set(assetId, parsed);
    return parsed;
  } catch {
    return null;
  }
}

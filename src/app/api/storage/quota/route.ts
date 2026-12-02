import { NextResponse } from "next/server";
import { getStorageProvider, GoogleDriveStorageProvider } from "@/lib/storage";

const TEN_GB = 10 * 1024 ** 3;
const ONE_TB = 1024 ** 4;

export async function GET() {
  const mode = process.env.STORAGE_PROVIDER ?? "local";

  if (mode === "gdrive") {
    try {
      const provider = getStorageProvider();
      if (provider instanceof GoogleDriveStorageProvider) {
        const quota = await provider.getStorageQuota();
        return NextResponse.json({
          provider: "gdrive",
          usedBytes: quota.usedBytes,
          limitBytes: quota.limitBytes,
        });
      }
    } catch {
      // Fallback if credentials are still being configured
      return NextResponse.json({
        provider: "gdrive",
        usedBytes: null,
        limitBytes: ONE_TB,
      });
    }
  }

  return NextResponse.json({
    provider: mode,
    usedBytes: null,
    limitBytes: TEN_GB,
  });
}

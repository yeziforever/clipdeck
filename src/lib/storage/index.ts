import { GoogleDriveStorageProvider } from "./gdrive";
import { LocalDiskStorageProvider } from "./local";
import { S3StorageProvider } from "./s3";
import type { StorageProvider } from "./types";

let cachedProvider: StorageProvider | null = null;

export function getStorageProvider(): StorageProvider {
  if (cachedProvider) return cachedProvider;

  const mode = process.env.STORAGE_PROVIDER ?? "local";
  cachedProvider =
    mode === "gdrive"
      ? new GoogleDriveStorageProvider()
      : mode === "s3"
        ? new S3StorageProvider()
        : new LocalDiskStorageProvider();

  return cachedProvider;
}

export * from "./types";
export { GoogleDriveStorageProvider } from "./gdrive";
export { LocalDiskStorageProvider } from "./local";
export { S3StorageProvider } from "./s3";

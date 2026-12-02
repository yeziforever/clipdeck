import { cookies } from "next/headers";
import { signHmacPayload, verifyHmacPayload } from "@/lib/security/crypto";

export const SHARE_SESSION_COOKIE = "clipdeck_share_session";

export interface ShareSessionPayload extends Record<string, unknown> {
  shareLinkId: string;
  tokenHashPrefix: string;
  guestName?: string;
  exp: number;
}

function getShareSecret(): string {
  return (
    process.env.SHARE_SESSION_SECRET ??
    "dev-only-share-session-secret-change-in-prod"
  );
}

export function mintShareSessionToken(params: {
  shareLinkId: string;
  tokenHash: string;
  guestName?: string;
  ttlSeconds?: number;
}): string {
  const exp = Math.floor(Date.now() / 1000) + (params.ttlSeconds ?? 86_400);
  const payload: Record<string, string | number> = {
    shareLinkId: params.shareLinkId,
    tokenHashPrefix: params.tokenHash.slice(0, 16),
    exp,
  };
  if (params.guestName) payload.guestName = params.guestName;
  return signHmacPayload(payload, getShareSecret());
}

export function verifyShareSessionToken(
  token: string
): ShareSessionPayload | null {
  const parsed = verifyHmacPayload<ShareSessionPayload>(
    token,
    getShareSecret()
  );
  if (!parsed || typeof parsed.shareLinkId !== "string") return null;
  return parsed;
}

export async function getShareSessionFromCookies(): Promise<ShareSessionPayload | null> {
  const jar = await cookies();
  const raw = jar.get(SHARE_SESSION_COOKIE)?.value;
  if (!raw) return null;
  return verifyShareSessionToken(raw);
}

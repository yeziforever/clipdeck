import { describe, expect, it } from "vitest";
import { canPerform } from "../auth/rbac";
import {
  hashPassword,
  sha256Hex,
  signHmacPayload,
  verifyHmacPayload,
  verifyPassword,
} from "../security/crypto";
import { floorToTwoHourWindow } from "../storage/types";

describe("security crypto & RBAC", () => {
  it("hashes and verifies passwords with scrypt", async () => {
    const hash = await hashPassword("super-secret-pass");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("super-secret-pass", hash)).toBe(true);
    expect(await verifyPassword("wrong-pass", hash)).toBe(false);
  });

  it("signs and verifies HMAC tokens and rejects expired or tampered tokens", () => {
    const secret = "test-hmac-secret";
    const valid = signHmacPayload(
      { key: "ws/video.mp4", exp: Math.floor(Date.now() / 1000) + 60 },
      secret
    );
    expect(verifyHmacPayload<{ key: string }>(valid, secret)?.key).toBe(
      "ws/video.mp4"
    );
    expect(verifyHmacPayload(valid, "wrong-secret")).toBeNull();
    expect(verifyHmacPayload(`${valid}tamper`, secret)).toBeNull();

    const expired = signHmacPayload(
      { key: "ws/video.mp4", exp: Math.floor(Date.now() / 1000) - 10 },
      secret
    );
    expect(verifyHmacPayload(expired, secret)).toBeNull();
  });

  it("produces deterministic SHA-256 hex for share tokens", () => {
    expect(sha256Hex("abc")).toHaveLength(64);
    expect(sha256Hex("abc")).toBe(sha256Hex("abc"));
  });

  it("enforces V1 RBAC permission matrix (guests cannot change review status)", () => {
    expect(canPerform("owner", "workspace:manage")).toBe(true);
    expect(canPerform("member", "workspace:manage")).toBe(false);
    expect(canPerform("member", "asset:update_status")).toBe(true);
    expect(canPerform("guest", "asset:stream")).toBe(true);
    expect(canPerform("guest", "comment:create")).toBe(true);
    expect(canPerform("guest", "asset:update_status")).toBe(false);
    expect(canPerform("guest", "share:manage")).toBe(false);
  });

  it("floors poster/sprite signing dates to deterministic 2-hour UTC windows", () => {
    const t1 = Date.UTC(2026, 11, 2, 10, 5, 0);
    const t2 = Date.UTC(2026, 11, 2, 11, 55, 0);
    expect(floorToTwoHourWindow(t1).toISOString()).toBe(
      floorToTwoHourWindow(t2).toISOString()
    );
  });
});

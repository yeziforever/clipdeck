import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { probeMp4HeaderBytes } from "../media/mp4-probe";

function makeBox(type: string, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + payload.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, out.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(payload, 8);
  return out;
}

describe("MP4 header-only browser guard", () => {
  it("accepts real faststart H.264 fixture (reading only first 64 KB)", async () => {
    const fixturePath = path.resolve(
      process.cwd(),
      "public/fixtures/sample-9x16.mp4"
    );
    const full = await readFile(fixturePath);
    const headerOnly = new Uint8Array(full.subarray(0, 65_536));

    const res = probeMp4HeaderBytes(headerOnly);
    expect(res.isMp4Container).toBe(true);
    expect(res.isFaststart).toBe(true);
    expect(res.videoCodec).toBe("avc1");
    expect(res.isWebSafe).toBe(true);
  });

  it("rejects non-faststart MP4 where mdat appears before moov", () => {
    const ftyp = makeBox("ftyp", new TextEncoder().encode("isom\0\0\0\0"));
    const mdat = makeBox("mdat", new Uint8Array(32));
    const moov = makeBox("moov", new TextEncoder().encode("avc1"));
    const combined = new Uint8Array(ftyp.length + mdat.length + moov.length);
    combined.set(ftyp, 0);
    combined.set(mdat, ftyp.length);
    combined.set(moov, ftyp.length + mdat.length);

    const res = probeMp4HeaderBytes(combined);
    expect(res.isMp4Container).toBe(true);
    expect(res.isFaststart).toBe(false);
    expect(res.isWebSafe).toBe(false);
    expect(res.reason).toMatch(/faststart/i);
  });

  it("rejects HEVC (hvc1) even when faststart is present", () => {
    const ftyp = makeBox("ftyp", new TextEncoder().encode("isom\0\0\0\0"));
    const moov = makeBox("moov", new TextEncoder().encode("trak....hvc1...."));
    const mdat = makeBox("mdat", new Uint8Array(16));
    const combined = new Uint8Array(ftyp.length + moov.length + mdat.length);
    combined.set(ftyp, 0);
    combined.set(moov, ftyp.length);
    combined.set(mdat, ftyp.length + moov.length);

    const res = probeMp4HeaderBytes(combined);
    expect(res.isFaststart).toBe(true);
    expect(res.videoCodec).toBe("hvc1");
    expect(res.isWebSafe).toBe(false);
    expect(res.reason).toMatch(/review-ingest/i);
  });
});

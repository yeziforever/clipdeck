export interface Mp4ProbeResult {
  isMp4Container: boolean;
  isFaststart: boolean;
  videoCodec: string | null;
  isWebSafe: boolean;
  reason?: string;
}

const DISALLOWED_CODECS = [
  "hvc1",
  "hev1",
  "apcn",
  "apch",
  "apcs",
  "apco",
  "ap4h",
  "av01",
] as const;

function readFourCC(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3)
  );
}

function findAsciiFourCC(bytes: Uint8Array, needle: string): boolean {
  const n0 = needle.charCodeAt(0);
  const n1 = needle.charCodeAt(1);
  const n2 = needle.charCodeAt(2);
  const n3 = needle.charCodeAt(3);
  for (let i = 0; i <= bytes.length - 4; i++) {
    if (
      bytes[i] === n0 &&
      bytes[i + 1] === n1 &&
      bytes[i + 2] === n2 &&
      bytes[i + 3] === n3
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Inspects ONLY the header bytes (e.g. first 64 KB) of an ISO-BMFF MP4/MOV file
 * without loading the full video into RAM.
 * Verifies:
 * 1. Valid MP4/MOV ftyp box
 * 2. `moov` atom appears BEFORE `mdat` (faststart)
 * 3. Codec is browser-safe H.264 (`avc1`) and not HEVC/ProRes
 */
export function probeMp4HeaderBytes(headerBytes: Uint8Array): Mp4ProbeResult {
  if (headerBytes.byteLength < 12) {
    return {
      isMp4Container: false,
      isFaststart: false,
      videoCodec: null,
      isWebSafe: false,
      reason: "File too small to be a valid MP4.",
    };
  }

  const view = new DataView(
    headerBytes.buffer,
    headerBytes.byteOffset,
    headerBytes.byteLength
  );

  let offset = 0;
  let hasFtyp = false;
  let moovOffset = -1;
  let mdatOffset = -1;

  while (offset + 8 <= headerBytes.byteLength) {
    let size = view.getUint32(offset, false);
    const type = readFourCC(view, offset + 4);

    if (size === 1 && offset + 16 <= headerBytes.byteLength) {
      // 64-bit extended box size
      const hi = view.getUint32(offset + 8, false);
      const lo = view.getUint32(offset + 12, false);
      size = hi * 2 ** 32 + lo;
    } else if (size === 0) {
      size = headerBytes.byteLength - offset;
    }

    if (size < 8) break;

    if (type === "ftyp") hasFtyp = true;
    if (type === "moov" && moovOffset === -1) moovOffset = offset;
    if (type === "mdat" && mdatOffset === -1) mdatOffset = offset;

    if (moovOffset !== -1 && mdatOffset !== -1) break;
    if (offset + size > headerBytes.byteLength) break;
    offset += size;
  }

  if (!hasFtyp) {
    return {
      isMp4Container: false,
      isFaststart: false,
      videoCodec: null,
      isWebSafe: false,
      reason:
        "Unsupported container. Drop into the Local Ingest CLI (review-ingest) to create a web-safe proxy.",
    };
  }

  const isFaststart =
    moovOffset !== -1 && (mdatOffset === -1 || moovOffset < mdatOffset);

  if (!isFaststart) {
    return {
      isMp4Container: true,
      isFaststart: false,
      videoCodec: null,
      isWebSafe: false,
      reason:
        "MP4 is missing faststart (moov atom is not at the start). Run Local Ingest CLI (review-ingest) to optimize for instant browser playback.",
    };
  }

  for (const disallowed of DISALLOWED_CODECS) {
    if (findAsciiFourCC(headerBytes, disallowed)) {
      return {
        isMp4Container: true,
        isFaststart: true,
        videoCodec: disallowed,
        isWebSafe: false,
        reason: `Codec '${disallowed}' is not universally browser-playable. Run Local Ingest CLI (review-ingest) to transcode an 8-bit H.264 proxy.`,
      };
    }
  }

  const hasAvc1 = findAsciiFourCC(headerBytes, "avc1");
  return {
    isMp4Container: true,
    isFaststart: true,
    videoCodec: hasAvc1 ? "avc1" : null,
    isWebSafe: hasAvc1,
    reason: hasAvc1
      ? undefined
      : "Could not verify H.264 (avc1) video track in header. Run Local Ingest CLI (review-ingest) for guaranteed playback.",
  };
}

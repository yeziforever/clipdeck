import { describe, expect, it } from "vitest";
import {
  clientPointToNormalized,
  computeRenderedVideoRect,
  computeSvgViewBox,
  formatAspectRatio,
  simplifyPolyline,
  type NormalizedPoint,
} from "../projection";

describe("aspect-fit video rect projection", () => {
  it("computes pillarboxed rect for 9:16 vertical video inside 16:10 container", () => {
    const rect = computeRenderedVideoRect(1600, 1000, 1080, 1920);
    expect(rect.top).toBe(0);
    expect(rect.height).toBe(1000);
    expect(rect.width).toBeCloseTo(562.5, 2);
    expect(rect.left).toBeCloseTo((1600 - 562.5) / 2, 2);
  });

  it("computes letterboxed rect for 16:9 horizontal video inside 4:3 container", () => {
    const rect = computeRenderedVideoRect(800, 600, 1920, 1080);
    expect(rect.left).toBe(0);
    expect(rect.width).toBe(800);
    expect(rect.height).toBeCloseTo(450, 2);
    expect(rect.top).toBeCloseTo(75, 2);
  });

  it("returns zero rect for invalid dimensions", () => {
    expect(computeRenderedVideoRect(0, 600, 1920, 1080)).toEqual({
      left: 0,
      top: 0,
      width: 0,
      height: 0,
    });
  });

  it("normalizes client points relative to computed SVG rect and clamps to [0, 1]", () => {
    const svgRect = { left: 500, top: 100, width: 400, height: 800 };
    expect(clientPointToNormalized(700, 500, svgRect)).toEqual([0.5, 0.5]);
    expect(clientPointToNormalized(100, 50, svgRect)).toEqual([0, 0]);
    expect(clientPointToNormalized(1200, 1200, svgRect)).toEqual([1, 1]);
  });

  it("computes uniform-stroke SVG viewBox for 9:16 and 16:9", () => {
    expect(computeSvgViewBox(1920, 1080)).toEqual({ vbWidth: 1000, vbHeight: 562.5 });
    expect(computeSvgViewBox(1080, 1920)).toEqual({ vbWidth: 1000, vbHeight: 1777.78 });
  });

  it("formats dynamic aspect ratios for any video format", () => {
    expect(formatAspectRatio(1080, 1920)).toBe("9:16");
    expect(formatAspectRatio(1080, 1350)).toBe("4:5");
    expect(formatAspectRatio(1080, 1080)).toBe("1:1");
    expect(formatAspectRatio(1920, 1080)).toBe("16:9");
    expect(formatAspectRatio(2560, 1080)).toBe("2.37:1");
  });

  it("simplifies dense freehand polylines via Ramer-Douglas-Peucker within maxPoints", () => {
    const pts: NormalizedPoint[] = [];
    for (let i = 0; i < 400; i++) {
      const t = i / 399;
      pts.push([t, 0.5 + Math.sin(t * Math.PI * 4) * 0.05]);
    }
    const simplified = simplifyPolyline(pts, 0.002, 250);
    expect(simplified.length).toBeLessThanOrEqual(250);
    expect(simplified.length).toBeLessThan(pts.length);
    expect(simplified[0]).toEqual(pts[0]);
    expect(simplified[simplified.length - 1]).toEqual(pts[pts.length - 1]);
  });
});

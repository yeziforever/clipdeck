"use client";

import { useRef, useState } from "react";
import {
  clientPointToNormalized,
  computeSvgViewBox,
  simplifyPolyline,
  type NormalizedPoint,
  type VideoRect,
} from "@/lib/projection";
import {
  type AnnotationColor,
  type AnnotationShape,
} from "@/lib/schemas/annotation";

export type DrawingTool = "select" | "freehand" | "arrow" | "rect" | "ellipse";

interface AnnotationCanvasProps {
  videoRect: VideoRect;
  videoWidth: number;
  videoHeight: number;
  tool: DrawingTool;
  color: AnnotationColor;
  draftShapes: AnnotationShape[];
  displayedShapes: AnnotationShape[];
  onAddShape: (shape: AnnotationShape) => void;
  onStartDrawing?: () => void;
}

function makeShapeId(): string {
  return `shp_${Math.random().toString(36).slice(2, 9)}`;
}

function renderShape(
  shape: AnnotationShape,
  vbWidth: number,
  vbHeight: number,
  keyPrefix: string
) {
  const strokeW = Math.max(1.5, shape.strokeWidth * vbWidth);

  switch (shape.type) {
    case "freehand": {
      const d = shape.points
        .map(
          ([nx, ny], idx) =>
            `${idx === 0 ? "M" : "L"} ${(nx * vbWidth).toFixed(2)} ${(
              ny * vbHeight
            ).toFixed(2)}`
        )
        .join(" ");
      return (
        <path
          key={`${keyPrefix}-${shape.id}`}
          d={d}
          fill="none"
          stroke={shape.color}
          strokeWidth={strokeW}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    }
    case "arrow": {
      const x1 = shape.from[0] * vbWidth;
      const y1 = shape.from[1] * vbHeight;
      const x2 = shape.to[0] * vbWidth;
      const y2 = shape.to[1] * vbHeight;
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const headLen = Math.max(14, strokeW * 4);
      const ax1 = x2 - headLen * Math.cos(angle - Math.PI / 6);
      const ay1 = y2 - headLen * Math.sin(angle - Math.PI / 6);
      const ax2 = x2 - headLen * Math.cos(angle + Math.PI / 6);
      const ay2 = y2 - headLen * Math.sin(angle + Math.PI / 6);
      return (
        <g key={`${keyPrefix}-${shape.id}`}>
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={shape.color}
            strokeWidth={strokeW}
            strokeLinecap="round"
          />
          <polyline
            points={`${ax1},${ay1} ${x2},${y2} ${ax2},${ay2}`}
            fill="none"
            stroke={shape.color}
            strokeWidth={strokeW}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      );
    }
    case "rect": {
      return (
        <rect
          key={`${keyPrefix}-${shape.id}`}
          x={shape.x * vbWidth}
          y={shape.y * vbHeight}
          width={shape.w * vbWidth}
          height={shape.h * vbHeight}
          fill="none"
          stroke={shape.color}
          strokeWidth={strokeW}
          rx={3}
        />
      );
    }
    case "ellipse": {
      return (
        <ellipse
          key={`${keyPrefix}-${shape.id}`}
          cx={shape.cx * vbWidth}
          cy={shape.cy * vbHeight}
          rx={shape.rx * vbWidth}
          ry={shape.ry * vbHeight}
          fill="none"
          stroke={shape.color}
          strokeWidth={strokeW}
        />
      );
    }
  }
}

export function AnnotationCanvas({
  videoRect,
  videoWidth,
  videoHeight,
  tool,
  color,
  draftShapes,
  displayedShapes,
  onAddShape,
  onStartDrawing,
}: AnnotationCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [activeShape, setActiveShape] = useState<AnnotationShape | null>(null);
  const startPointRef = useRef<NormalizedPoint | null>(null);

  if (videoRect.width <= 0 || videoRect.height <= 0) return null;

  const { vbWidth, vbHeight } = computeSvgViewBox(videoWidth, videoHeight);
  const isDrawingEnabled = tool !== "select";

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDrawingEnabled || !svgRef.current) return;
    if (draftShapes.length >= 20) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    onStartDrawing?.();

    const pt = clientPointToNormalized(
      e.clientX,
      e.clientY,
      svgRef.current.getBoundingClientRect()
    );
    startPointRef.current = pt;

    const strokeWidth = 0.006;
    if (tool === "freehand") {
      setActiveShape({
        id: makeShapeId(),
        type: "freehand",
        color,
        strokeWidth,
        points: [pt, pt],
      });
    } else if (tool === "arrow") {
      setActiveShape({
        id: makeShapeId(),
        type: "arrow",
        color,
        strokeWidth,
        from: pt,
        to: pt,
      });
    } else if (tool === "rect") {
      setActiveShape({
        id: makeShapeId(),
        type: "rect",
        color,
        strokeWidth,
        x: pt[0],
        y: pt[1],
        w: 0,
        h: 0,
      });
    } else if (tool === "ellipse") {
      setActiveShape({
        id: makeShapeId(),
        type: "ellipse",
        color,
        strokeWidth,
        cx: pt[0],
        cy: pt[1],
        rx: 0,
        ry: 0,
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!activeShape || !startPointRef.current || !svgRef.current) return;

    const pt = clientPointToNormalized(
      e.clientX,
      e.clientY,
      svgRef.current.getBoundingClientRect()
    );
    const [sx, sy] = startPointRef.current;

    if (activeShape.type === "freehand") {
      setActiveShape({
        ...activeShape,
        points: [...activeShape.points, pt],
      });
    } else if (activeShape.type === "arrow") {
      setActiveShape({
        ...activeShape,
        to: pt,
      });
    } else if (activeShape.type === "rect") {
      setActiveShape({
        ...activeShape,
        x: Math.min(sx, pt[0]),
        y: Math.min(sy, pt[1]),
        w: Math.abs(pt[0] - sx),
        h: Math.abs(pt[1] - sy),
      });
    } else if (activeShape.type === "ellipse") {
      setActiveShape({
        ...activeShape,
        cx: (sx + pt[0]) / 2,
        cy: (sy + pt[1]) / 2,
        rx: Math.abs(pt[0] - sx) / 2,
        ry: Math.abs(pt[1] - sy) / 2,
      });
    }
  };

  const handlePointerUp = () => {
    if (!activeShape) return;

    if (activeShape.type === "freehand") {
      const simplified = simplifyPolyline(activeShape.points, 0.002, 250);
      if (simplified.length >= 2) {
        onAddShape({ ...activeShape, points: simplified });
      }
    } else if (activeShape.type === "arrow") {
      const dist = Math.hypot(
        activeShape.to[0] - activeShape.from[0],
        activeShape.to[1] - activeShape.from[1]
      );
      if (dist > 0.005) onAddShape(activeShape);
    } else if (activeShape.type === "rect") {
      if (activeShape.w > 0.005 || activeShape.h > 0.005) {
        onAddShape(activeShape);
      }
    } else if (activeShape.type === "ellipse") {
      if (activeShape.rx > 0.005 || activeShape.ry > 0.005) {
        onAddShape(activeShape);
      }
    }

    setActiveShape(null);
    startPointRef.current = null;
  };

  return (
    <svg
      ref={svgRef}
      data-testid="annotation-canvas"
      viewBox={`0 0 ${vbWidth} ${vbHeight}`}
      preserveAspectRatio="none"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={{
        position: "absolute",
        left: `${videoRect.left}px`,
        top: `${videoRect.top}px`,
        width: `${videoRect.width}px`,
        height: `${videoRect.height}px`,
        touchAction: isDrawingEnabled ? "none" : "auto",
      }}
      className={
        isDrawingEnabled
          ? "z-20 cursor-crosshair select-none"
          : "pointer-events-none z-20"
      }
    >
      {displayedShapes.map((s) => renderShape(s, vbWidth, vbHeight, "saved"))}
      {draftShapes.map((s) => renderShape(s, vbWidth, vbHeight, "draft"))}
      {activeShape
        ? renderShape(activeShape, vbWidth, vbHeight, "active")
        : null}
    </svg>
  );
}

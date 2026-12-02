"use client";

import { useEffect } from "react";

interface PlayerHotkeyHandlers {
  disabled?: boolean;
  onTogglePlay: () => void;
  onStepFrame: (delta: number) => void;
  onShuttle: (direction: -1 | 0 | 1) => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onSetLoopIn?: () => void;
  onSetLoopOut?: () => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return target.closest("[role='dialog']") !== null;
}

export function usePlayerHotkeys(handlers: PlayerHotkeyHandlers): void {
  const {
    disabled = false,
    onTogglePlay,
    onStepFrame,
    onShuttle,
    onToggleMute,
    onToggleFullscreen,
    onSetLoopIn,
    onSetLoopOut,
  } = handlers;

  useEffect(() => {
    if (disabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;

      switch (e.key) {
        case " ":
          e.preventDefault();
          onTogglePlay();
          break;
        case "ArrowLeft":
          e.preventDefault();
          onStepFrame(e.shiftKey ? -10 : -1);
          break;
        case "ArrowRight":
          e.preventDefault();
          onStepFrame(e.shiftKey ? 10 : 1);
          break;
        case "j":
        case "J":
          e.preventDefault();
          onShuttle(-1);
          break;
        case "k":
        case "K":
          e.preventDefault();
          onShuttle(0);
          break;
        case "l":
        case "L":
          e.preventDefault();
          onShuttle(1);
          break;
        case "m":
        case "M":
          e.preventDefault();
          onToggleMute();
          break;
        case "f":
        case "F":
          e.preventDefault();
          onToggleFullscreen();
          break;
        case "i":
        case "I":
          if (onSetLoopIn) {
            e.preventDefault();
            onSetLoopIn();
          }
          break;
        case "o":
        case "O":
          if (onSetLoopOut) {
            e.preventDefault();
            onSetLoopOut();
          }
          break;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    disabled,
    onTogglePlay,
    onStepFrame,
    onShuttle,
    onToggleMute,
    onToggleFullscreen,
    onSetLoopIn,
    onSetLoopOut,
  ]);
}

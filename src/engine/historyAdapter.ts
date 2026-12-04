import { CeramicHistoryAdapter, CeramicHistoryEntry } from '../types/ceramic';

const MAX_HISTORY_SIZE = 30;

/**
 * Lightweight working history stack for sculpting & painting steps.
 *
 * [Codex Phase 2 Handoff Target]
 * Extend with keyboard shortcuts (Ctrl+Z / Ctrl+Y), delta compression for paint ImageData,
 * and cross-act timeline scrubbing.
 */
export function createHistoryAdapter(): CeramicHistoryAdapter {
  const undoStack: CeramicHistoryEntry[] = [];
  const redoStack: CeramicHistoryEntry[] = [];

  return {
    push(entry: CeramicHistoryEntry) {
      undoStack.push(entry);
      if (undoStack.length > MAX_HISTORY_SIZE) {
        undoStack.shift();
      }
      redoStack.length = 0;
    },
    undo(): CeramicHistoryEntry | null {
      const entry = undoStack.pop();
      if (!entry) return null;
      redoStack.push(entry);
      return entry;
    },
    redo(): CeramicHistoryEntry | null {
      const entry = redoStack.pop();
      if (!entry) return null;
      undoStack.push(entry);
      return entry;
    },
    canUndo() {
      return undoStack.length > 0;
    },
    canRedo() {
      return redoStack.length > 0;
    },
    clear() {
      undoStack.length = 0;
      redoStack.length = 0;
    },
  };
}

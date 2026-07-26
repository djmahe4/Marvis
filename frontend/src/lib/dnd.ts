// frontend/src/lib/dnd.ts
// Shared native drag-and-drop helpers, extracted from ClusterBoard.tsx so the
// circuit grid (a future phase) can reuse the same working pattern instead of
// a DnD library (the plan explicitly forbids adding one).

// Custom MIME type for the dragged payload -- NOT text/plain. Using a
// custom type means an arbitrary text/link dragged in from elsewhere on the
// page (or the desktop) never matches dataTransfer.getData() here, so it
// can't accidentally register as a drop of ours.
export const DRAG_MIME_TYPE = 'application/x-marvis-item';

// Per-drop-target enter/leave counter, not a boolean: `dragleave` fires when
// the pointer crosses onto a child element within the same drop target, so a
// plain boolean flag flickers on/off as the pointer moves within the zone.
// Use one instance per board/grid (e.g. `useRef(new DragEnterCounter())`).
export class DragEnterCounter {
  private counts: Record<string, number> = {};

  enter(targetId: string): void {
    this.counts[targetId] = (this.counts[targetId] || 0) + 1;
  }

  /** Returns true when the target has fully left (count reached zero). */
  leave(targetId: string): boolean {
    this.counts[targetId] = Math.max(0, (this.counts[targetId] || 0) - 1);
    return this.counts[targetId] === 0;
  }

  reset(): void {
    this.counts = {};
  }
}

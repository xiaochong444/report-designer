import type { RenderBandBox, RenderComponentBox, RenderPage, RenderText } from '../render-document/types';

interface TrackedTextEntry {
  band: RenderBandBox;
  component: RenderText;
  indexInBand: number;
}

function isSameTrack(a: RenderText, b: RenderText): boolean {
  if (a.sourceComponentId && b.sourceComponentId && a.sourceComponentId !== b.sourceComponentId) {
    return false;
  }
  return Math.abs(a.x - b.x) < 0.3 && Math.abs(a.width - b.width) < 0.3;
}

/**
 * Stimulsoft-style ProcessingDuplicates post-pass (`merge` | `hide`).
 * Runs per page across consecutive data bands so identical values in the same column
 * merge cleanly into a single tall box (or hide duplicates) without crossing page boundaries.
 */
export function applyProcessingDuplicatesPass(pages: RenderPage[]): RenderPage[] {
  for (const page of pages) {
    // Track last seen box per sourceComponentId (or x+width key) on this page
    const activeRuns = new Map<string, TrackedTextEntry>();

    for (const band of page.items) {
      if (band.bandType !== 'data' && band.bandType !== 'hierarchicalData') {
        activeRuns.clear();
        continue;
      }

      const seenInBand = new Set<string>();
      const indicesToRemove: number[] = [];

      band.components.forEach((comp, idx) => {
        if (comp.type !== 'text' || !('content' in comp)) return;
        const textComp = comp as RenderText;
        const mode = textComp.processingDuplicates;
        if (!mode || mode === 'none') return;

        const key = textComp.sourceComponentId || `${Math.round(textComp.x * 10)}_${Math.round(textComp.width * 10)}`;
        seenInBand.add(key);

        const prev = activeRuns.get(key);
        const verticallyAdjacent = prev
          ? Math.abs((prev.component.y + prev.component.height) - textComp.y) <= 1.2
          : false;

        if (prev && isSameTrack(prev.component, textComp) && prev.component.content === textComp.content) {
          if (mode === 'merge' && verticallyAdjacent) {
            prev.component.height = Math.round(((textComp.y + textComp.height) - prev.component.y) * 100) / 100;
            indicesToRemove.push(idx);
            return;
          }
          if (mode === 'hide') {
            textComp.content = '';
            return;
          }
        }

        activeRuns.set(key, { band, component: textComp, indexInBand: idx });
      });

      if (indicesToRemove.length > 0) {
        for (let i = indicesToRemove.length - 1; i >= 0; i -= 1) {
          band.components.splice(indicesToRemove[i], 1);
        }
      }

      // Break runs for tracks missing in this band
      for (const existingKey of Array.from(activeRuns.keys())) {
        if (!seenInBand.has(existingKey)) {
          activeRuns.delete(existingKey);
        }
      }
    }
  }

  return pages;
}

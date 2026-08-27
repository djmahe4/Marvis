import React from 'react';
import { Drawer } from '../../../ui';
import ScraperPanel from '../panels/ScraperPanel';
import type { ScrapeResult } from '../types';

interface ContentDrawerProps {
  open: boolean;
  onClose: () => void;
  persist: boolean;
  scrapeResults: Record<string, ScrapeResult>;
  onScrapeResultsChange: (r: Record<string, ScrapeResult>) => void;
  lastScrapeKey: string | null;
  onLastScrapeKeyChange: (k: string | null) => void;
}

/** "Load Blog / Content" -- a focused drawer around the homepage scraper,
 * split out from the Sources drawer's tab strip per the design note to
 * convert the crowded Sources+Blog tab into separate drawers. */
export const ContentDrawer: React.FC<ContentDrawerProps> = ({ open, onClose, ...scraperProps }) => (
  <Drawer open={open} onClose={onClose} title="Load Blog / Content" side="right">
    <ScraperPanel {...scraperProps} />
  </Drawer>
);

export default ContentDrawer;

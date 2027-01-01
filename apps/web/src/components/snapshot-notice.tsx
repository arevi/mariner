import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

/** Shown on every page load: ingestion has stopped, so the map is a fixed snapshot. */
export function SnapshotNotice() {
  return (
    <Dialog defaultOpen>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Live data has ended</DialogTitle>
          <DialogDescription>
            As of January 1st, 2027, the vessel data stream is no longer available. The information displayed is from the last snapshot and
            will not update.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button />}>View snapshot</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

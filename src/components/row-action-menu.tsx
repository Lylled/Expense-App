import { IconButton } from '@/components/icon-button';
import { showActionSheet, type ActionSheetAction } from '@/lib/action-sheet-store';

export type RowActionMenuProps = {
  label: string;
  onEdit: () => void;
  // Categories only - an expense row has nothing to archive.
  onArchive?: () => void;
  onDelete: () => void;
};

/** A list row's "..." button: opens the shared action sheet with the row's
 * actions. Only a plain icon button per row - the sheet itself is mounted
 * once (ActionSheetHost), however long the list. */
export function RowActionMenu({ label, onEdit, onArchive, onDelete }: RowActionMenuProps) {
  function openMenu() {
    const actions: ActionSheetAction[] = [
      { label: 'Muokkaa', onPress: onEdit },
      ...(onArchive ? [{ label: 'Arkistoi', onPress: onArchive }] : []),
      { label: 'Poista', onPress: onDelete, destructive: true },
    ];
    showActionSheet({ title: label, actions });
  }

  return <IconButton icon="more" onPress={openMenu} accessibilityLabel={`Toiminnot: ${label}`} />;
}

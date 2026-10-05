import { useState } from 'react';

// Cancel on a form with unsaved edits asks first (DiscardChangesSheet);
// with nothing changed it just leaves. Spread `sheetProps` onto the sheet.
export function useDiscardGuard(isDirty: boolean, onCancel: () => void) {
  const [isOpen, setIsOpen] = useState(false);

  return {
    requestCancel: () => (isDirty ? setIsOpen(true) : onCancel()),
    sheetProps: {
      isOpen,
      onKeepEditing: () => setIsOpen(false),
      onDiscard: () => {
        setIsOpen(false);
        onCancel();
      },
    },
  };
}

import { Box, Button, DialogActions } from '@mui/material';
import type { ReactNode } from 'react';
import { useIntl } from 'react-intl';

/**
 * The foot of a dialog that does one thing: Cancel, and the action, which
 * says what it is doing while it runs ("Add location", then "Adding…").
 *
 * Both buttons are disabled while it runs. Nothing can abort a request once
 * sent, so a Cancel pressed mid-save would close the dialog while the write
 * still landed — a cancel that cancels nothing. 37 of the 46 footers this
 * replaced already said so; nine let Cancel through.
 *
 * The dialog itself holds back the same way, with
 * `onClose={submitting ? undefined : close}`, so Escape and a click on the
 * backdrop cannot do what Cancel cannot.
 *
 * The action submits the dialog's form. `onConfirm` is for a dialog with no
 * form, a confirmation, where the button itself is the whole input.
 *
 * `disabled` is the dialog's own reason not to go yet (nothing chosen, a
 * total that does not add up), on top of a save being in flight.
 *
 * `start` is an action of another kind, at the left, away from the two:
 * Edit's Remove, which asks first. `beforeCancel` is a way out beside
 * Cancel, for what keeps the action off: Hand over's Edit the record.
 */
export function DialogFooter({
  submitting,
  onCancel,
  label,
  pendingLabel,
  disabled = false,
  destructive = false,
  cancelLabel,
  onConfirm,
  describedBy,
  start,
  beforeCancel,
}: {
  submitting: boolean;
  onCancel: () => void;
  /** What the action does: "Add location". */
  label: string;
  /** What it says while doing it: "Adding…". */
  pendingLabel: string;
  disabled?: boolean;
  /** Red, for an action that cannot be taken back: voiding, deleting. */
  destructive?: boolean;
  /** "Keep it", where Cancel would read as the action. */
  cancelLabel?: string;
  onConfirm?: () => void;
  /** The id of what says why the action is off, for screen readers. */
  describedBy?: string;
  start?: ReactNode;
  beforeCancel?: ReactNode;
}) {
  const intl = useIntl();

  return (
    <DialogActions>
      {start && <Box sx={{ mr: 'auto' }}>{start}</Box>}
      {beforeCancel}
      <Button variant="text" onClick={onCancel} disabled={submitting}>
        {cancelLabel ??
          intl.formatMessage({
            id: 'common.cancel',
            defaultMessage: 'Cancel',
          })}
      </Button>
      <Button
        type={onConfirm ? 'button' : 'submit'}
        color={destructive ? 'error' : 'primary'}
        disabled={submitting || disabled}
        onClick={onConfirm}
        aria-describedby={describedBy}
      >
        {submitting ? pendingLabel : label}
      </Button>
    </DialogActions>
  );
}

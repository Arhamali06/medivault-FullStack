import type { IconName } from '../patient/icons/iconNames';
import { Modal } from '../patient/ui/Modal';

interface Question {
  title: string;
  message: string;
  confirmLabel: string;
  /** Label of the button that closes the dialog without acting. Defaults to "Cancel". */
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}

const markOf = ({ title, danger }: Question): IconName => {
  if (/^log out/i.test(title)) return 'out';
  if (/^(delete|clear)/i.test(title)) return 'trash';
  return danger ? 'warn' : 'help';
};

/** Asks before something happens. The same dialog for patients, doctors and administrators. */
export function ConfirmDialog({ question, onClose }: { question: Question; onClose: () => void }) {
  const { title, message, confirmLabel, cancelLabel = 'Cancel', danger, onConfirm } = question;
  return (
    <Modal
      title={title}
      note={message}
      icon={markOf(question)}
      size="small"
      ask={danger ? 'danger' : 'plain'}
      onClose={onClose}
    >
      <div className="m-actions">
        <button type="button" className="m-btn" onClick={onClose}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className={danger ? 'm-btn danger' : 'm-btn primary'}
          onClick={() => {
            onClose();
            onConfirm();
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

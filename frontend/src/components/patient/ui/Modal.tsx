import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useBodyScrollLock } from '../../../hooks/useBodyScrollLock';
import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/iconNames';

interface ModalProps {
  title: string;
  /** One line below the title. */
  note?: ReactNode;
  /** Mark beside the title. */
  icon?: IconName;
  /** Color of the mark: a type of record, for example. */
  kind?: string;
  /** 'wide' for dialogs with a lot to read or fill in. */
  size?: 'small' | 'wide';
  /** Asks or warns: the mark is large and the text is in the middle. */
  ask?: 'plain' | 'danger';
  onClose: () => void;
  children?: ReactNode;
}

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

export function Modal({ title, note, icon, kind, size, ask, onClose, children }: ModalProps) {
  const titleId = useId();
  const noteId = useId();
  const dialog = useRef<HTMLDivElement>(null);
  useBodyScrollLock();

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const node = dialog.current;
    if (node && !node.contains(document.activeElement)) node.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (event.defaultPrevented) return;
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !node) return;
      const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
  }, [onClose]);

  // At the top of the page, so that a card or animation around the opener cannot clip it.
  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        ref={dialog}
        className={['modal', size && `is-${size}`, ask && `is-ask is-${ask}`]
          .filter(Boolean)
          .join(' ')}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={note ? noteId : undefined}
        tabIndex={-1}
      >
        <div className="modal-head">
          {icon && (
            <span className="modal-mark" data-kind={kind ?? ''}>
              <Icon name={icon} />
            </span>
          )}
          <div>
            <h2 id={titleId}>{title}</h2>
            {note && <p id={noteId}>{note}</p>}
          </div>
          <button type="button" className="modal-x" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

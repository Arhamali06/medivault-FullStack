import { useRef, type ReactNode } from 'react';
import { resizePhoto } from '../../utils/resizePhoto';
import { Icon } from '../patient/icons/Icon';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE = 10 * 1024 * 1024;

interface PhotoButtonProps {
  /** The photo as it is now. */
  children: ReactNode;
  hasPhoto: boolean;
  /** Saves the photo; '' removes it. Returns what went wrong. */
  onSave: (photo: string) => Promise<string | null>;
  notify: (message: string) => void;
}

/** The profile photo, with a button on it to choose another one. */
export function PhotoButton({ children, hasPhoto, onSave, notify }: PhotoButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  const change = async (file: File | undefined) => {
    if (!file) return;
    if (!TYPES.includes(file.type)) {
      notify('Use a JPG, PNG, or WebP photo.');
      return;
    }
    if (file.size > MAX_SIZE) {
      notify('The maximum photo size is 10 MB.');
      return;
    }
    try {
      notify((await onSave(await resizePhoto(file))) ?? 'Profile photo updated.');
    } catch {
      notify('This photo could not be read. Try another file.');
    }
  };
  return (
    <div className="me-photo">
      <button
        type="button"
        aria-label="Change profile photo"
        onClick={() => input.current?.click()}
      >
        {children}
        <Icon name="cam" />
      </button>
      {hasPhoto && (
        <button
          type="button"
          className="page-link"
          onClick={async () => notify((await onSave('')) ?? 'Profile photo removed.')}
        >
          Remove
        </button>
      )}
      <input
        ref={input}
        type="file"
        hidden
        accept={TYPES.join(',')}
        aria-label="Profile photo file"
        onChange={(event) => {
          void change(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
    </div>
  );
}

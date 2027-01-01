import type { ButtonHTMLAttributes, ReactNode } from 'react';
import Icon from './Icon';
import { cx } from '../../../utils/classNames';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  loadingLabel?: string;
  leading?: ReactNode;
  withArrow?: boolean;
}

export default function Button({
  loading = false, loadingLabel = 'Please wait…', leading, withArrow = true, className, children, disabled, ...rest
}: ButtonProps) {
  return (
    <button className={cx('mv-btn', className)} disabled={disabled || loading} aria-busy={loading} {...rest}>
      {loading ? (
        <>
          <svg className="mv-btn__beat" viewBox="0 0 100 40" aria-hidden="true"><path d="M0 22h38l4-5 4 5h4l4-18 6 30 5-16 3 4h32" pathLength="100" /></svg>
          {loadingLabel}
        </>
      ) : (
        <>
          {leading}
          {children}
          {withArrow && <Icon name="arrowRight" size={20} />}
        </>
      )}
    </button>
  );
}

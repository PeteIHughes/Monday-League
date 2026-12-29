import { useEffect, useRef, useState } from 'react';
import styles from './LoginDialog.module.css';

interface LoginDialogProps {
  open: boolean;
  loginNames: string[];
  initialUser: string;
  isLoading: boolean;
  canCancel: boolean;
  promptMessage?: string;
  onSubmit: (userName: string) => void;
  onCancel: () => void;
}

function LoginDialogInner({
  loginNames,
  initialUser,
  isLoading,
  canCancel,
  promptMessage,
  onSubmit,
  onCancel,
}: Omit<LoginDialogProps, 'open'>) {
  const [selectedName, setSelectedName] = useState(initialUser);
  const selectRef = useRef<HTMLSelectElement | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      selectRef.current?.focus();
    }, 20);
    return () => clearTimeout(timer);
  }, []);

  const isWaitingForNames = isLoading && loginNames.length === 0;
  const resolvedValue = loginNames.includes(selectedName) ? selectedName : '';

  const handleConfirm = () => {
    if (!resolvedValue) return;
    onSubmit(resolvedValue);
  };

  const handleKeyDownEscape = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && canCancel) {
      e.preventDefault();
      onCancel();
    }
  };

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-dialog-title"
      onKeyDown={handleKeyDownEscape}
    >
      <div className={styles.dialog}>
        <h2 id="login-dialog-title" className={styles.title}>
          Monday League
        </h2>

        <p className={styles.meta}>
          {promptMessage || 'Who is logging on? Select your name to continue.'}
        </p>

        <div className={styles.field}>
          <label htmlFor="login-user-select" className={styles.label}>
            Your Name
          </label>
          <select
            ref={selectRef}
            id="login-user-select"
            className={styles.select}
            value={resolvedValue}
            disabled={isWaitingForNames}
            onChange={(e) => setSelectedName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && resolvedValue) {
                e.preventDefault();
                handleConfirm();
              }
            }}
          >
            <option value="">
              {isWaitingForNames ? 'Loading players...' : '-- Select Name --'}
            </option>
            {loginNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.actions}>
          {canCancel && (
            <button
              type="button"
              className={styles.cancelBtn}
              onClick={onCancel}
            >
              Cancel
            </button>
          )}
          <button
            id="confirm-login-btn"
            type="button"
            className={styles.confirmBtn}
            disabled={!resolvedValue || isWaitingForNames}
            onClick={handleConfirm}
          >
            Continue
          </button>
        </div>
      </div>
    </div>
  );
}

export function LoginDialog({ open, ...props }: LoginDialogProps) {
  if (!open) return null;
  return <LoginDialogInner {...props} />;
}

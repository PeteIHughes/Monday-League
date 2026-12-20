import { useEffect, useRef, useState } from 'react';
import styles from './AdminPasswordDialog.module.css';

interface AdminPasswordDialogProps {
  open: boolean;
  isVerifying: boolean;
  errorMessage: string | null;
  onSubmit: (password: string) => void;
  onCancel: () => void;
}

function AdminPasswordDialogInner({
  isVerifying,
  errorMessage,
  onSubmit,
  onCancel,
}: Omit<AdminPasswordDialogProps, 'open'>) {
  const [password, setPassword] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
    return () => clearTimeout(timer);
  }, []);

  const handleConfirm = () => {
    if (isVerifying || !password.trim()) return;
    onSubmit(password);
  };

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-auth-title"
    >
      <div className={styles.dialog}>
        <h2 id="admin-auth-title" className={styles.title}>
          Admin Access
        </h2>
        <p className={styles.meta}>
          Enter the league admin password to manage the current week, roster, substitutes, scores and points.
        </p>

        <div className={styles.field}>
          <label htmlFor="admin-password-input" className={styles.label}>
            Admin Password
          </label>
          <input
            ref={inputRef}
            id="admin-password-input"
            name="league-admin-access-code"
            type="text"
            className={`${styles.input} ${styles.maskedInput}`}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            data-lpignore="true"
            data-1p-ignore="true"
            data-form-type="other"
            placeholder="Enter password"
            value={password}
            disabled={isVerifying}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleConfirm();
              } else if (e.key === 'Escape' && !isVerifying) {
                e.preventDefault();
                onCancel();
              }
            }}
          />
        </div>

        {errorMessage && (
          <p className={styles.errorText} role="alert">
            {errorMessage}
          </p>
        )}

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.cancelBtn}
            disabled={isVerifying}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            id="confirm-admin-auth-btn"
            type="button"
            className={styles.confirmBtn}
            disabled={isVerifying || !password.trim()}
            onClick={handleConfirm}
          >
            {isVerifying ? 'Checking...' : 'Unlock'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminPasswordDialog({ open, ...props }: AdminPasswordDialogProps) {
  if (!open) return null;
  return <AdminPasswordDialogInner {...props} />;
}

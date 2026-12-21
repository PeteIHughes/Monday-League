import styles from './ExportDialog.module.css';

interface ExportDialogProps {
  open: boolean;
  week: number | null;
  courseName: string;
  submittedBy: string;
  isExporting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ExportDialog({
  open,
  week,
  courseName,
  submittedBy,
  isExporting,
  onConfirm,
  onCancel,
}: ExportDialogProps) {
  if (!open) return null;

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-dialog-title"
    >
      <div className={styles.dialog}>
        <h2 id="export-dialog-title" className={styles.title}>
          Submit Match Scores
        </h2>
        <p className={styles.meta}>
          {week !== null ? `Week ${week} · ` : ''}
          {courseName}
        </p>

        <p className={styles.submitterNote}>
          Submitting as <strong>{submittedBy}</strong>.
        </p>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.cancelBtn}
            disabled={isExporting}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            id="confirm-export-btn"
            type="button"
            className={styles.confirmBtn}
            disabled={!submittedBy || isExporting}
            onClick={onConfirm}
          >
            {isExporting ? 'Submitting...' : 'Submit'}
          </button>
        </div>
      </div>
    </div>
  );
}

import styles from './ExportDialog.module.css';

interface ExportDialogProps {
  open: boolean;
  week: number | null;
  courseName: string;
  submitterNames: string[];
  submittedBy: string;
  isExporting: boolean;
  onChangeSubmittedBy: (name: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ExportDialog({
  open,
  week,
  courseName,
  submitterNames,
  submittedBy,
  isExporting,
  onChangeSubmittedBy,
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
          Export Match Scores
        </h2>
        <p className={styles.meta}>
          {week !== null ? `Week ${week} · ` : ''}
          {courseName}
        </p>

        <div className={styles.field}>
          <label htmlFor="submitted-by-select" className={styles.label}>
            Submitted By
          </label>
          <select
            id="submitted-by-select"
            className={styles.select}
            value={submittedBy}
            disabled={isExporting}
            onChange={(e) => onChangeSubmittedBy(e.target.value)}
          >
            <option value="">-- Select Name --</option>
            {submitterNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>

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
            {isExporting ? 'Exporting...' : 'Submit Export'}
          </button>
        </div>
      </div>
    </div>
  );
}

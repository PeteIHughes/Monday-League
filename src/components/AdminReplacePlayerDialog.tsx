import { useState } from 'react';
import type { Player } from '../types/league';
import { MAX_PLAYERS_PER_TEAM } from '../utils/admin';
import styles from './AdminReplacePlayerDialog.module.css';

interface AdminReplacePlayerDialogProps {
  open: boolean;
  teamName: string;
  existingPlayers: Player[];
  newPlayerName: string;
  newPlayerHandicap: number;
  requiredRemovalCount: number;
  isSaving: boolean;
  onConfirm: (removePlayerNames: string[]) => void;
  onCancel: () => void;
}

function AdminReplacePlayerDialogInner({
  teamName,
  existingPlayers,
  newPlayerName,
  newPlayerHandicap,
  requiredRemovalCount,
  isSaving,
  onConfirm,
  onCancel,
}: Omit<AdminReplacePlayerDialogProps, 'open'>) {
  const [selectedNames, setSelectedNames] = useState<string[]>([]);

  const isSingle = requiredRemovalCount === 1;
  const canConfirm = selectedNames.length === requiredRemovalCount && !isSaving;

  const toggleName = (name: string) => {
    if (isSaving) return;
    if (isSingle) {
      setSelectedNames([name]);
      return;
    }
    setSelectedNames((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="replace-player-dialog-title"
    >
      <div className={styles.dialog}>
        <h2 id="replace-player-dialog-title" className={styles.title}>
          Remove a Teammate on {teamName}
        </h2>
        <p className={styles.message}>
          Teams can only have {MAX_PLAYERS_PER_TEAM} players. Select{' '}
          {requiredRemovalCount === 1
            ? 'which teammate to remove'
            : `${requiredRemovalCount} teammates to remove`}{' '}
          before adding <strong>{newPlayerName}</strong> (Hcp {newPlayerHandicap}).
        </p>

        <div className={styles.optionsList}>
          {existingPlayers.map((player) => {
            const checked = selectedNames.includes(player.name);
            return (
              <label
                key={player.name}
                className={`${styles.optionLabel} ${
                  checked ? styles.optionLabelSelected : ''
                }`}
              >
                <span className={styles.optionLeft}>
                  <input
                    type={isSingle ? 'radio' : 'checkbox'}
                    name="replace-teammate-choice"
                    className={styles.optionControl}
                    checked={checked}
                    disabled={isSaving}
                    onChange={() => toggleName(player.name)}
                  />
                  <span className={styles.optionName}>{player.name}</span>
                </span>
                <span className={styles.optionMeta}>Hcp {player.handicap}</span>
              </label>
            );
          })}
        </div>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.cancelBtn}
            disabled={isSaving}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            id="confirm-replace-teammate-btn"
            type="button"
            className={styles.confirmBtn}
            disabled={!canConfirm}
            onClick={() => onConfirm(selectedNames)}
          >
            {isSaving ? 'Saving...' : 'Remove & Add Player'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminReplacePlayerDialog({
  open,
  ...props
}: AdminReplacePlayerDialogProps) {
  if (!open) return null;
  return <AdminReplacePlayerDialogInner {...props} />;
}

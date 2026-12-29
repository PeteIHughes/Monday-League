import { useEffect, useRef, useState } from 'react';
import type { UserContactEntry } from '../types/league';
import {
  isPresetCarrierValue,
  normalizeCarrierDomain,
  TEXT_CARRIER_OPTIONS,
  TEXT_CARRIER_OTHER_VALUE,
  validateContactInput,
} from '../utils/contacts';
import styles from './ContactInfoForm.module.css';

interface ContactInfoFormProps {
  userName: string;
  contact: UserContactEntry | null;
  contactsAvailable: boolean;
  isSaving: boolean;
  idPrefix?: string;
  autoFocusEmail?: boolean;
  closeLabel?: string;
  onClose?: () => void;
  onSave: (input: {
    name: string;
    email: string;
    textNumber: string;
    textCarrier: string;
  }) => Promise<{ ok: boolean; message: string }>;
}

function getInitialCarrierSelection(carrier: string): {
  selectValue: string;
  customValue: string;
} {
  const cleaned = normalizeCarrierDomain(carrier);
  if (!cleaned) {
    return { selectValue: '', customValue: '' };
  }
  if (isPresetCarrierValue(cleaned)) {
    return { selectValue: cleaned, customValue: '' };
  }
  return { selectValue: TEXT_CARRIER_OTHER_VALUE, customValue: cleaned };
}

export function ContactInfoForm({
  userName,
  contact,
  contactsAvailable,
  isSaving,
  idPrefix = 'contact',
  autoFocusEmail = false,
  closeLabel = 'Close',
  onClose,
  onSave,
}: ContactInfoFormProps) {
  const initialCarrier = getInitialCarrierSelection(contact?.textCarrier ?? '');
  const [email, setEmail] = useState(contact?.email ?? '');
  const [textNumber, setTextNumber] = useState(contact?.textNumber ?? '');
  const [carrierSelect, setCarrierSelect] = useState(initialCarrier.selectValue);
  const [customCarrier, setCustomCarrier] = useState(initialCarrier.customValue);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const emailRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!autoFocusEmail) return;
    const timer = setTimeout(() => {
      emailRef.current?.focus();
    }, 20);
    return () => clearTimeout(timer);
  }, [autoFocusEmail, userName]);

  // Reset fields whenever the selected user or their loaded contact record changes
  useEffect(() => {
    const nextCarrier = getInitialCarrierSelection(contact?.textCarrier ?? '');
    setEmail(contact?.email ?? '');
    setTextNumber(contact?.textNumber ?? '');
    setCarrierSelect(nextCarrier.selectValue);
    setCustomCarrier(nextCarrier.customValue);
  }, [
    userName,
    contact?.name,
    contact?.email,
    contact?.textNumber,
    contact?.textCarrier,
  ]);

  useEffect(() => {
    setFeedback(null);
  }, [userName]);

  const handleSubmit = async () => {
    if (!userName || isSaving) return;
    setFeedback(null);

    const rawCarrier =
      carrierSelect === TEXT_CARRIER_OTHER_VALUE ? customCarrier : carrierSelect;
    const validation = validateContactInput({
      email,
      textNumber,
      textCarrier: rawCarrier,
    });

    if (!validation.ok) {
      setFeedback({
        ok: false,
        message: validation.error ?? 'Please check your contact info.',
      });
      return;
    }

    const result = await onSave({
      name: userName,
      email: validation.email,
      textNumber: validation.textNumber,
      textCarrier: validation.textCarrier,
    });

    if (result.ok) {
      setEmail(validation.email);
      setTextNumber(validation.textNumber);
      const savedCarrier = getInitialCarrierSelection(validation.textCarrier);
      setCarrierSelect(savedCarrier.selectValue);
      setCustomCarrier(savedCarrier.customValue);
    }
    setFeedback(result);
  };

  const emailId = `${idPrefix}-email-input`;
  const numberId = `${idPrefix}-number-input`;
  const carrierSelectId = `${idPrefix}-carrier-select`;
  const carrierCustomId = `${idPrefix}-carrier-custom`;
  const feedbackId = `${idPrefix}-save-feedback`;
  const saveBtnId =
    idPrefix === 'contact' ? 'save-contact-btn' : `${idPrefix}-save-btn`;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void handleSubmit();
      }}
    >
      <p className={styles.meta}>
        Update email and text alert info for{' '}
        <strong className={styles.userHighlight}>{userName}</strong>.
      </p>

      {!contactsAvailable && !contact && (
        <p className={styles.notice} role="status">
          No existing contact info was loaded from the Contacts sheet. Saving will
          add or update your row on the eMails sheet.
        </p>
      )}

      <div className={styles.field}>
        <label htmlFor={emailId} className={styles.label}>
          Email
        </label>
        <input
          ref={emailRef}
          id={emailId}
          type="email"
          className={styles.input}
          placeholder="you@example.com"
          autoComplete="email"
          value={email}
          disabled={isSaving}
          onChange={(e) => {
            setEmail(e.target.value);
            if (feedback) setFeedback(null);
          }}
        />
      </div>

      <div className={styles.field}>
        <label htmlFor={numberId} className={styles.label}>
          Text Number
        </label>
        <input
          id={numberId}
          type="tel"
          inputMode="tel"
          className={styles.input}
          placeholder="10-digit number (e.g. 5551234567)"
          autoComplete="tel"
          value={textNumber}
          disabled={isSaving}
          onChange={(e) => {
            setTextNumber(e.target.value);
            if (feedback) setFeedback(null);
          }}
        />
      </div>

      <div className={styles.field}>
        <label htmlFor={carrierSelectId} className={styles.label}>
          Text Carrier
        </label>
        <select
          id={carrierSelectId}
          className={styles.select}
          value={carrierSelect}
          disabled={isSaving}
          onChange={(e) => {
            setCarrierSelect(e.target.value);
            if (feedback) setFeedback(null);
          }}
        >
          <option value="">-- None / Not Set --</option>
          {TEXT_CARRIER_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
          <option value={TEXT_CARRIER_OTHER_VALUE}>
            Other (enter gateway domain)...
          </option>
        </select>
      </div>

      {carrierSelect === TEXT_CARRIER_OTHER_VALUE && (
        <div className={styles.field}>
          <label htmlFor={carrierCustomId} className={styles.label}>
            Custom Carrier Gateway
          </label>
          <input
            id={carrierCustomId}
            type="text"
            className={styles.input}
            placeholder="e.g. txt.att.net"
            value={customCarrier}
            disabled={isSaving}
            onChange={(e) => {
              setCustomCarrier(e.target.value);
              if (feedback) setFeedback(null);
            }}
          />
        </div>
      )}

      {feedback && (
        <div
          id={feedbackId}
          role="status"
          className={`${styles.feedback} ${
            feedback.ok ? styles.feedbackOk : styles.feedbackErr
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className={styles.actions}>
        {onClose && (
          <button
            type="button"
            className={styles.cancelBtn}
            disabled={isSaving}
            onClick={onClose}
          >
            {closeLabel}
          </button>
        )}
        <button
          id={saveBtnId}
          type="submit"
          className={styles.confirmBtn}
          disabled={isSaving}
        >
          {isSaving ? 'Saving...' : 'Save Contact Info'}
        </button>
      </div>
    </form>
  );
}

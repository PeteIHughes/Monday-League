import { useEffect, useMemo, useRef, useState } from 'react';
import type { UserContactEntry } from '../types/league';
import { findContactForUser } from '../utils/contacts';
import { ContactInfoForm } from './ContactInfoForm';
import shared from './shared.module.css';
import styles from './ContactInfoPage.module.css';

interface ContactInfoPageProps {
  currentUser: string | null;
  loginNames: string[];
  contacts: UserContactEntry[];
  contactsAvailable: boolean;
  isLoading: boolean;
  isSaving: boolean;
  onSaveContact: (input: {
    name: string;
    email: string;
    textNumber: string;
    textCarrier: string;
  }) => Promise<{ ok: boolean; message: string }>;
}

export function ContactInfoPage({
  currentUser,
  loginNames,
  contacts,
  contactsAvailable,
  isLoading,
  isSaving,
  onSaveContact,
}: ContactInfoPageProps) {
  const [selectedName, setSelectedName] = useState('');
  const [pendingName, setPendingName] = useState('');
  const selectRef = useRef<HTMLSelectElement | null>(null);

  const isWaitingForNames = isLoading && loginNames.length === 0;
  const resolvedPendingName = loginNames.includes(pendingName) ? pendingName : '';
  const activeUserName =
    currentUser && currentUser.trim()
      ? currentUser.trim()
      : loginNames.includes(selectedName)
        ? selectedName
        : '';

  useEffect(() => {
    if (!activeUserName) {
      selectRef.current?.focus();
    }
  }, [activeUserName]);

  const selectedContact = useMemo(
    () => findContactForUser(contacts, activeUserName),
    [contacts, activeUserName]
  );

  const handleContinue = () => {
    if (!resolvedPendingName) return;
    setSelectedName(resolvedPendingName);
  };

  const handleChangeUser = () => {
    setPendingName(activeUserName);
    setSelectedName('');
  };

  return (
    <div className={shared.page}>
      <div className={shared.headerRow}>
        <h1 className={shared.pageTitle}>Contact Info</h1>
      </div>

      <section className={styles.cardWrap} aria-labelledby="contact-page-card-title">
        <div className={styles.card}>
          {!activeUserName ? (
            <>
              <h2 id="contact-page-card-title" className={styles.cardTitle}>
                Select Your Name
              </h2>
              <p className={styles.cardMeta}>
                Choose your name to view or update your email and text alert contact
                info.
              </p>

              <div className={styles.field}>
                <label htmlFor="contact-page-user-select" className={styles.label}>
                  Your Name
                </label>
                <select
                  ref={selectRef}
                  id="contact-page-user-select"
                  className={styles.select}
                  value={resolvedPendingName}
                  disabled={isWaitingForNames}
                  onChange={(e) => setPendingName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && resolvedPendingName) {
                      e.preventDefault();
                      handleContinue();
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
                <button
                  id="contact-page-continue-btn"
                  type="button"
                  className={styles.confirmBtn}
                  disabled={!resolvedPendingName || isWaitingForNames}
                  onClick={handleContinue}
                >
                  Continue
                </button>
              </div>
            </>
          ) : (
            <>
              <h2 id="contact-page-card-title" className={styles.cardTitle}>
                My Contact Info
              </h2>
              <ContactInfoForm
                userName={activeUserName}
                contact={selectedContact}
                contactsAvailable={contactsAvailable}
                isSaving={isSaving}
                idPrefix="contact-page"
                autoFocusEmail={!currentUser}
                closeLabel="Change Name"
                onClose={currentUser ? undefined : handleChangeUser}
                onSave={onSaveContact}
              />
            </>
          )}
        </div>
      </section>
    </div>
  );
}

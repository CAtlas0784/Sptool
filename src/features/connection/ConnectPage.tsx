import { useState, type SubmitEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { normalizeBaseUrl } from '../../api/client';
import { errorText, useI18n } from '../../i18n/i18n';
import { mockToken } from '../../mocks/enabled';
import styles from './connection.module.css';
import { savedUrl, useSession } from './session';

export function ConnectPage() {
  const { t } = useI18n();
  const { expired, connect } = useSession();
  const navigate = useNavigate();
  const [url, setUrl] = useState(savedUrl);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const baseUrl = normalizeBaseUrl(url);
    if (baseUrl === null) return setProblem(t('serverUrlInvalid'));
    if (!token.trim()) return setProblem(t('tokenMissing'));
    setProblem(null);
    setBusy(true);
    try {
      await connect({ baseUrl, token: token.trim() });
      void navigate('/items');
    } catch (error) {
      setProblem(errorText(error, t));
      setBusy(false);
    }
  };

  const message = problem ?? (expired ? t('error_UNAUTHORIZED') : null);

  return (
    <main className={styles.page}>
      <form className={styles.form} onSubmit={submit} noValidate>
        <h1>{t('connectTitle')}</h1>
        <label className={styles.field}>
          <span>{t('serverUrl')}</span>
          <input
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            aria-describedby="url-help"
            spellCheck={false}
          />
        </label>
        <p id="url-help" className={styles.help}>{t('serverUrlHelp')}</p>
        <label className={styles.field}>
          <span>{t('token')}</span>
          <input
            type="password"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            aria-describedby="token-help"
            autoComplete="off"
          />
        </label>
        <p id="token-help" className={styles.help}>{t('tokenHelp')}</p>
        {mockToken && <p className={styles.mock}>{t('mockTokenHint', { token: mockToken })}</p>}
        {message && <p role="alert" className="error">{message}</p>}
        <button type="submit" className="primary" disabled={busy}>
          {busy ? t('connecting') : t('connect')}
        </button>
      </form>
    </main>
  );
}

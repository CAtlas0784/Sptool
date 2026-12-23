import { useEffect, useState, type SubmitEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { normalizeBaseUrl } from '../../api/client';
import { NetworkError } from '../../api/errors';
import { errorText, useI18n } from '../../i18n/i18n';
import { mockToken } from '../../mocks/enabled';
import styles from './connection.module.css';
import { hosted, savedUrl, useSession } from './session';
import { pairingUnsupported, usePairing } from './usePairing';

/** ที่อยู่เดียวที่ PS อนุญาต (`sptool.allowedOrigins`) */
const PS_SITE = 'https://sptool.vercel.app';

function Countdown({ endsAt }: { endsAt: number }) {
  const { t } = useI18n();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <span>{t('pairTimeLeft', { seconds: Math.max(0, Math.ceil((endsAt - now) / 1000)) })}</span>;
}

export function ConnectPage() {
  const { t } = useI18n();
  const { expired, connect } = useSession();
  const navigate = useNavigate();
  const [url, setUrl] = useState(savedUrl);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { pairing, start, cancel } = usePairing(async (baseUrl, received) => {
    await connect({ baseUrl, token: received });
    void navigate('/sync');
  });
  const waiting = pairing.step === 'waiting';
  const unsupported = pairingUnsupported(pairing);
  // เว็บในเครื่องมี proxy ที่ใช้ token อยู่แล้ว ส่วนเว็บที่ deploy ให้กดอนุญาตเป็นหลัก
  const [manual, setManual] = useState(!hosted());

  /** เว็บ https เรียกเครื่องของผู้ใช้ เบราว์เซอร์อาจถามสิทธิ์ และซ่อนคำตอบ 403 ของที่อยู่ที่ PS ไม่อนุญาต */
  const explain = (error: unknown) => {
    const text = errorText(error, t);
    if (!(error instanceof NetworkError) || !hosted()) return text;
    return window.location.origin === PS_SITE ? `${text}\n${t('localAccessHint')}` : t('error_ORIGIN_NOT_ALLOWED');
  };

  const pair = () => {
    const baseUrl = normalizeBaseUrl(url);
    if (baseUrl === null) return setProblem(t('serverUrlInvalid'));
    setProblem(null);
    void start(baseUrl);
  };
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const baseUrl = normalizeBaseUrl(url);
    if (baseUrl === null) return setProblem(t('serverUrlInvalid'));
    if (!token.trim()) return setProblem(t('tokenMissing'));
    cancel();
    setProblem(null);
    setBusy(true);
    try {
      await connect({ baseUrl, token: token.trim() });
      void navigate('/sync');
    } catch (error) {
      setProblem(explain(error));
      setBusy(false);
    }
  };

  const message =
    problem ??
    (unsupported ? t('pairUnsupported')
    : pairing.step === 'failed' ? explain(pairing.error)
    : pairing.step === 'denied' ? t('pairDenied')
    : pairing.step === 'expired' ? t('pairExpired')
    : expired && pairing.step === 'idle' ? t(hosted() ? 'pairRevoked' : 'error_UNAUTHORIZED')
    : null);

  return (
    <main className="page">
      <h1>{t('connectTitle')}</h1>
      <form className={`sheet ${styles.form}`} onSubmit={submit} noValidate>
        {waiting ? (
          <div className={styles.waiting}>
            <p>{t('pairCompare')}</p>
            <p className={styles.code} role="status" aria-label={t('pairCode', { code: pairing.code })}>
              {pairing.code.replace(/^(\d{3})(\d{3})$/, '$1 $2')}
            </p>
            <p className={styles.help}><Countdown endsAt={pairing.endsAt} /></p>
            <button type="button" onClick={cancel}>{t('pairCancel')}</button>
          </div>
        ) : (
          <>
            <p>{t('pairHelp')}</p>
            <button type="button" className="primary" disabled={pairing.step === 'asking' || busy} onClick={pair}>
              {pairing.step === 'asking' ? t('connecting') : t('pairStart')}
            </button>
          </>
        )}
        {message && <p role="alert" className="error">{message}</p>}
        <details className={styles.manual} open={manual || unsupported} onToggle={(event) => setManual(event.currentTarget.open)}>
          <summary>{t('pairManual')}</summary>
          <label className="field">
            <span>{t('serverUrl')}</span>
            <input type="url" value={url} disabled={waiting} onChange={(event) => setUrl(event.target.value)} aria-describedby="url-help" spellCheck={false} />
          </label>
          <p id="url-help" className={styles.help}>{t('serverUrlHelp')}</p>
          <label className="field">
            <span>{t('token')}</span>
            <input type="password" value={token} onChange={(event) => setToken(event.target.value)} aria-describedby="token-help" autoComplete="off" />
          </label>
          <p id="token-help" className={styles.help}>{t('tokenHelp')}</p>
          {mockToken && <p className={styles.mock}>{t('mockTokenHint', { token: mockToken })}</p>}
          <button type="submit" disabled={busy}>{busy ? t('connecting') : t('connectWithToken')}</button>
        </details>
      </form>
    </main>
  );
}

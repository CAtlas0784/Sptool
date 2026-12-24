import { useEffect, useState, type SubmitEvent } from 'react';
import { normalizeBaseUrl } from '../../api/client';
import { NetworkError } from '../../api/errors';
import { errorText, useI18n } from '../../i18n/i18n';
import styles from './connection.module.css';
import { hosted, useSession } from './session';

/** ที่อยู่เดียวที่ PS อนุญาต (`sptool.allowedOrigins`) */
const PS_SITE = 'https://sptool.vercel.app';

/** หา PS ให้เองตอนเปิด แสดงเฉพาะเมื่อยังต่อไม่ได้ */
export function ConnectPanel() {
  const { t } = useI18n();
  const { session, access, status, ask, setUrl } = useSession();
  const [url, setInput] = useState(session.baseUrl);
  const [invalid, setInvalid] = useState(false);
  useEffect(ask, [ask]);

  /** เบราว์เซอร์ซ่อนคำตอบ 403 ของที่อยู่ที่ PS ไม่อนุญาต จึงต้องดูจากที่อยู่เว็บเอง */
  const explain = (error: unknown) => {
    if (!(error instanceof NetworkError)) return errorText(error, t);
    if (hosted() && window.location.origin !== PS_SITE) return t('error_ORIGIN_NOT_ALLOWED');
    return access === 'prompt' ? `${t('errorNetwork')}\n${t('localAccessHint')}` : t('errorNetwork');
  };
  const problem = access === 'denied' ? t('localAccessDenied') : status.isError && !status.isFetching ? explain(status.error) : null;

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const baseUrl = normalizeBaseUrl(url);
    setInvalid(baseUrl === null);
    if (baseUrl !== null) setUrl(baseUrl);
  };

  return (
    <div className={`sheet ${styles.panel}`}>
      <p>{t('syncOffline')}</p>
      {problem ? <p role="alert" className="error">{problem}</p> : <p role="status">{t(access === 'prompt' ? 'connectingAsk' : 'connecting')}</p>}
      {access !== 'denied' && (
        <button type="button" className="primary" disabled={status.isFetching} onClick={() => void status.refetch()}>{t('retry')}</button>
      )}
      <details className={styles.address}>
        <summary>{t('changeAddress')}</summary>
        <form onSubmit={submit} noValidate>
          <label className="field">
            <span>{t('serverUrl')}</span>
            <input type="url" value={url} onChange={(event) => setInput(event.target.value)} aria-invalid={invalid} aria-describedby="url-help" spellCheck={false} />
          </label>
          <p id="url-help" className={styles.help}>{t('serverUrlHelp')}</p>
          {invalid && <p role="alert" className="error">{t('serverUrlInvalid')}</p>}
          <button type="submit">{t('useAddress')}</button>
        </form>
      </details>
    </div>
  );
}

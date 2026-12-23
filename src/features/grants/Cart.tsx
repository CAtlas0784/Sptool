import { useId } from 'react';
import { ItemImage } from '../../components/ItemImage';
import { errorText, itemName, useI18n } from '../../i18n/i18n';
import { ConnectLink } from '../connection/NeedsToken';
import { useSession } from '../connection/session';
import { OnlineMark, usePlayers } from '../players/PlayerSelect';
import { checkAmount, lineKey, MAX_LINES, type CartLine } from './cartLines';
import styles from './grants.module.css';
import { useGrants } from './GrantProvider';

function Line({ line }: { line: CartLine }) {
  const { t, lang } = useI18n();
  const { locked, failure, setAmount, remove } = useGrants();
  const { item, amount } = line;
  const key = lineKey(item);
  // จอแคบมีตะกร้าสองชุดใน DOM จึงใช้ key เป็น id ไม่ได้
  const problemId = useId();
  const name = itemName(item, lang);
  const max = item.maxStack?.toLocaleString() ?? '';
  const problem = checkAmount(line);
  const message =
    problem === 'invalid' ? t('amountInvalid')
    : problem === 'too-high' ? t('amountTooHigh', { max })
    : failure?.line === key ? errorText(failure.error, t)
    : null;
  const step = (delta: number) => setAmount(key, String(Math.max(1, Math.trunc(Number(amount) || 0) + delta)));

  return (
    <li className={styles.line}>
      <div className={styles.lineHead}>
        <span className={styles.art}><ItemImage type={item.type} id={item.id} /></span>
        <span className={styles.lineName}>{name}</span>
        <button type="button" className={styles.remove} disabled={locked} onClick={() => remove(key)} aria-label={t('remove', { name })}>
          ×
        </button>
      </div>
      <div className={styles.lineBody}>
        <span className={styles.meta}>
          {name !== `ID ${item.id}` && <span>{item.id}</span>}
          {max && <span>{t('maximum', { max })}</span>}
        </span>
        <span className={styles.stepper}>
          <button type="button" disabled={locked} onClick={() => step(-1)} aria-label={t('decrease', { name })}>−</button>
          <input
            className={styles.amount}
            inputMode="numeric"
            value={amount}
            disabled={locked}
            onChange={(event) => setAmount(key, event.target.value.trim())}
            onFocus={(event) => event.target.select()}
            aria-label={t('amountOf', { name })}
            aria-invalid={message !== null}
            aria-describedby={message ? problemId : undefined}
          />
          <button type="button" disabled={locked} onClick={() => step(1)} aria-label={t('increase', { name })}>+</button>
        </span>
      </div>
      {message && <p id={problemId} className="error">{message}</p>}
    </li>
  );
}

function Receipt() {
  const { t, lang } = useI18n();
  const { receipt } = useGrants();
  if (!receipt) return null;
  return (
    <div className={styles.receipt}>
      <strong>✓ {t(`delivery_${receipt.result.delivery}`)}</strong>
      <span className={styles.meta}>{t('recipient')} {receipt.uid}</span>
      <ul>
        {receipt.result.granted.map((entry) => {
          const line = receipt.lines.find(({ item }) => lineKey(item) === lineKey(entry));
          return (
            <li key={lineKey(entry)}>
              <span>{itemName(line?.item ?? entry, lang)}</span>
              <span className={styles.numbers}>{entry.before.toLocaleString()} → {entry.after.toLocaleString()}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function UnknownOutcome() {
  const { t } = useI18n();
  const { session, needsToken } = useSession();
  const { attempt, failure, retry, discard } = useGrants();
  if (!attempt) return null;
  const sameServer = attempt.baseUrl === session.baseUrl;
  return (
    <div role="alert" className={styles.unknown}>
      <strong>! {t('unknownTitle')}</strong>
      <p>{sameServer ? t('unknownBody') : t('unknownOtherServer', { url: attempt.baseUrl })}</p>
      {failure && <p className={styles.meta}>{errorText(failure.error, t)}</p>}
      {needsToken || !sameServer ? (
        <ConnectLink />
      ) : (
        <button type="button" className="primary" onClick={retry}>{t('retrySame')}</button>
      )}
      <button type="button" onClick={() => window.confirm(t('discardConfirm')) && discard()}>{t('discard')}</button>
    </div>
  );
}

export function Cart() {
  const { t } = useI18n();
  const { uid, lines, phase, failure, submit } = useGrants();
  const { needsToken } = useSession();
  const player = usePlayers().data?.find((entry) => entry.uid === uid);
  const ready = uid !== null && lines.length > 0 && lines.length <= MAX_LINES && !lines.some(checkAmount);

  return (
    <div className={styles.cart}>
      <h2>{t('cart', { count: lines.length })}</h2>
      <div className={styles.body}>
        <div role="status"><Receipt /></div>
        {lines.length === 0 && <p className={styles.empty}>{t('cartEmpty')}</p>}
        {lines.length > 0 && (
          <ul>
            {lines.map((line) => <Line key={lineKey(line.item)} line={line} />)}
          </ul>
        )}
      </div>
      <div className={styles.checkout}>
        <p className={styles.recipient}>
          <span>{t('recipient')}</span>
          {uid ? <strong>{uid}</strong> : <span className={styles.missing}>{t('recipientMissing')}</span>}
          {player?.name && <span>{player.name}</span>}
          {player && <OnlineMark player={player} />}
        </p>
        {lines.length > MAX_LINES && <p role="alert" className="error">{t('tooManyLines', { max: MAX_LINES })}</p>}
        {phase === 'editing' && failure && <p role="alert" className="error">{errorText(failure.error, t)}</p>}
        {phase === 'unknown' ? (
          <UnknownOutcome />
        ) : needsToken ? (
          <ConnectLink />
        ) : (
          <button type="button" className="primary" disabled={!ready || phase === 'sending'} onClick={submit}>
            {phase === 'sending' ? t('granting') : t('grant', { count: lines.length })}
          </button>
        )}
      </div>
    </div>
  );
}

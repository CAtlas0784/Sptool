import { Link } from 'react-router-dom';
import { useI18n } from '../../i18n/i18n';
import { useSession } from './session';

export function ConnectLink() {
  const { t } = useI18n();
  return <Link to="/connect" className="button primary">{t('connectTitle')}</Link>;
}

/** แสดงแทนข้อมูลในหน้า ไม่กั้นไม่ให้เข้าเว็บ */
export function NeedsToken() {
  const { t } = useI18n();
  const { expired } = useSession();
  return (
    <div role="status" className="notice">
      <p>{t(expired ? 'error_UNAUTHORIZED' : 'needsToken')}</p>
      <p><ConnectLink /></p>
    </div>
  );
}

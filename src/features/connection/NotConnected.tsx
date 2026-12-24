import { Link } from 'react-router-dom';
import { useI18n } from '../../i18n/i18n';
import { useStatus } from './session';

export function ConnectLink() {
  const { t } = useI18n();
  return <Link to="/sync" className="button primary">{t('connectTitle')}</Link>;
}

/** แสดงแทนข้อมูลในหน้า ไม่กั้นไม่ให้เข้าเว็บ */
export function NotConnected() {
  const { t } = useI18n();
  const status = useStatus();
  if (status.isLoading) return <p role="status" className="notice">{t('connecting')}</p>;
  return (
    <div role="status" className="notice">
      <p>{t('needsPs')}</p>
      <p><ConnectLink /></p>
    </div>
  );
}

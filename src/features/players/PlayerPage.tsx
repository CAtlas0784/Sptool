import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { errorText, useI18n } from '../../i18n/i18n';
import { NeedsToken } from '../connection/NeedsToken';
import { useSession } from '../connection/session';
import { useGrants } from '../grants/GrantProvider';

/** bare คือหน้าที่วางหัวเรื่องและระยะขอบเองเมื่อมีข้อมูลแล้ว
 *  หน้าที่ทำงานกับผู้เล่นคนเดียว เปลี่ยนคนแล้วเริ่มใหม่ทั้งหน้า ร่างที่แก้ค้างไว้จึงไม่ข้ามไปหาคนอื่น */
export function PlayerPage({ title, bare = false, className, children }: {
  title: string;
  bare?: boolean;
  className?: string | undefined;
  children: (uid: string) => ReactNode;
}) {
  const { t } = useI18n();
  const { uid } = useGrants();
  const { needsToken } = useSession();
  if (bare && uid && !needsToken) return <main key={uid} className={className}>{children(uid)}</main>;
  return (
    <main className="page">
      <h1>{title}</h1>
      {needsToken ? <NeedsToken /> : uid ? <div key={uid}>{children(uid)}</div> : <p className="notice">{t('profileChoose')}</p>}
    </main>
  );
}

/** สถานะโหลดและ error ของข้อมูลหนึ่งชุด */
export function QueryView<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  const { t } = useI18n();
  if (query.data !== undefined) return children(query.data);
  if (query.isError) {
    return (
      <div role="alert" className="notice">
        <p className="error">{errorText(query.error, t)}</p>
        <button type="button" onClick={() => query.refetch()}>{t('retry')}</button>
      </div>
    );
  }
  return <p role="status" className="notice">{t('loading')}</p>;
}

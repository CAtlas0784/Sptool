import type { ReactNode } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import styles from './App.module.css';
import { AccountPage } from './features/account/AccountPage';
import { BackupPage } from './features/backup/BackupPage';
import { BoardPage } from './features/board/BoardPage';
import { BuildPage } from './features/build/BuildPage';
import { ItemsPage } from './features/catalog/ItemsPage';
import { CharactersPage } from './features/characters/CharactersPage';
import { ConnectPage } from './features/connection/ConnectPage';
import { SessionProvider, useSession, useStatus } from './features/connection/session';
import { ConsolePage } from './features/console/ConsolePage';
import { GrantProvider } from './features/grants/GrantProvider';
import { InventoryPage } from './features/inventory/InventoryPage';
import { PlayerSelect } from './features/players/PlayerSelect';
import { ProfilePage } from './features/profile/ProfilePage';
import { SyncPage } from './features/sync/SyncPage';
import { TeamsPage } from './features/teams/TeamsPage';
import { I18nProvider, useI18n } from './i18n/i18n';
import type { MessageKey } from './i18n/messages';
import { mockEnabled } from './mocks/enabled';
import { useCommitSignal } from './motion/motion';
import { SmoothNavLink } from './motion/SmoothLink';
import { useWorkspace, WorkspaceProvider } from './workspace/WorkspaceProvider';

type Page = { path: string; label: MessageKey; /** หน้าที่อ่านจาก PS แสดงเฉพาะเมื่อ PS ต่ออยู่และมีฟีเจอร์นี้ */ feature?: string };

/** เมนูหลักห้าอัน อันที่มีหลายหน้าแสดงหน้าย่อยเป็นแถวที่สอง ทุกอันเปิดได้โดยไม่ต้องต่อ PS */
const MENU: { label: MessageKey; pages: [Page, ...Page[]] }[] = [
  { label: 'navCharacters', pages: [{ path: '/characters', label: 'navCharacters' }] },
  { label: 'navTeams', pages: [{ path: '/teams', label: 'navTeams' }] },
  { label: 'navItems', pages: [{ path: '/items', label: 'navItems' }, { path: '/inventory', feature: 'inventory', label: 'navInventory' }] },
  {
    label: 'navSync',
    pages: [
      { path: '/sync', label: 'navSync' },
      { path: '/account', feature: 'account', label: 'navAccount' },
      { path: '/profile', feature: 'profile', label: 'navProfile' },
      { path: '/console', feature: 'commands', label: 'navConsole' },
      { path: '/connect', label: 'connectTitle' },
    ],
  },
  { label: 'navBackup', pages: [{ path: '/backup', label: 'navBackup' }] },
];

function Footer() {
  const { t, lang } = useI18n();
  const { manifest } = useWorkspace().game;
  return (
    <p className={styles.footer}>
      <span>{t('unofficial')}</span>
      {manifest && <span>{t('gameData', { version: manifest.game.version, date: new Date(manifest.updatedAt).toLocaleDateString(lang, { dateStyle: 'medium' }) })}</span>}
    </p>
  );
}

function Shell() {
  const { t, toggle } = useI18n();
  const { session, needsToken, disconnect } = useSession();
  const { pathname } = useLocation();
  useCommitSignal();
  const status = useStatus();
  const connected = status.isSuccess && !needsToken;
  const features = status.data?.features;
  const menu = MENU.map(({ label, pages }) => ({
    label,
    pages: pages.filter(({ feature }) => !feature || (connected && features?.includes(feature))),
  }));
  const current = MENU.find(({ pages }) => pages.some(({ path }) => pathname.startsWith(path)));
  const subpages = menu.find(({ label }) => label === current?.label)?.pages ?? [];
  const usesPlayer = ['/items', '/inventory', '/account', '/profile', '/console'].includes(pathname);
  // กระดานและหน้าปั้นบิลด์เต็มจอ หัวเว็บจึงลอยอยู่บนภาพ
  const overlay = pathname.startsWith('/characters') && pathname !== '/characters/all';

  return (
    <div className={styles.shell} data-overlay={overlay}>
      <header className={styles.header}>
        <div className={styles.brand}>
          SPtool
          {mockEnabled && <span className={styles.mock}>{t('mock')}</span>}
        </div>
        <nav aria-label={t('mainNav')}>
          {menu.map(({ label, pages }) => {
            const inside = current?.label === label;
            return (
              <SmoothNavLink key={label} to={pages[0]?.path ?? '/'} className={inside ? styles.current : undefined}>
                {t(label)}
                {inside && <span className={styles.underline} />}
              </SmoothNavLink>
            );
          })}
        </nav>
        <div className={styles.status}>
          {/* ผู้เล่นมีความหมายเฉพาะหน้าที่คุยกับ PS หน้า Sync มีช่องเลือกของตัวเอง */}
          {connected && usesPlayer && <PlayerSelect />}
          <SmoothNavLink to="/connect">{connected ? `● ${t('connected')}` : `○ ${t('notConnected')}`}</SmoothNavLink>
          {connected && session.token && <button type="button" className={styles.disconnect} onClick={disconnect}>{t('disconnect')}</button>}
          <button type="button" onClick={toggle}>{t('switchLanguage')}</button>
        </div>
      </header>
      {current && subpages.length > 1 && (
        <nav className={styles.pages} aria-label={t(current.label)}>
          {subpages.map(({ path, label }) => <SmoothNavLink key={path} to={path}>{t(label)}</SmoothNavLink>)}
        </nav>
      )}
      <Outlet />
      {!overlay && <Footer />}
    </div>
  );
}

/** ซ่อนหน้าเฉพาะเมื่อ PS บอกชัดว่าไม่รองรับ ระหว่างที่ยังไม่รู้ให้เปิดดูได้ */
function Requires({ feature, children }: { feature: string; children: ReactNode }) {
  const { t } = useI18n();
  const features = useStatus().data?.features;
  return !features || features.includes(feature) ? children : <main className="page"><p className="notice">{t('notSupported')}</p></main>;
}

export function App() {
  return (
    <I18nProvider>
      <SessionProvider>
        <GrantProvider>
          <WorkspaceProvider>
          <Routes>
            <Route element={<Shell />}>
              <Route path="/connect" element={<ConnectPage />} />
              <Route path="/items" element={<ItemsPage />} />
              <Route path="/inventory" element={<Requires feature="inventory"><InventoryPage /></Requires>} />
              <Route path="/characters" element={<BoardPage />} />
              <Route path="/characters/all" element={<CharactersPage />} />
              <Route path="/characters/:id" element={<BuildPage />} />
              <Route path="/profile" element={<Requires feature="profile"><ProfilePage /></Requires>} />
              <Route path="/sync" element={<SyncPage />} />
              <Route path="/backup" element={<BackupPage />} />
              <Route path="/teams" element={<TeamsPage />} />
              <Route path="/account" element={<Requires feature="account"><AccountPage /></Requires>} />
              <Route path="/console" element={<Requires feature="commands"><ConsolePage /></Requires>} />
              <Route path="*" element={<Navigate to="/characters" replace />} />
            </Route>
          </Routes>
          </WorkspaceProvider>
        </GrantProvider>
      </SessionProvider>
    </I18nProvider>
  );
}

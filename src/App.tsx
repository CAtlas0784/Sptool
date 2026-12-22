import type { ReactNode } from 'react';
import { Navigate, NavLink, Outlet, Route, Routes } from 'react-router-dom';
import styles from './App.module.css';
import { AccountPage } from './features/account/AccountPage';
import { ItemsPage } from './features/catalog/ItemsPage';
import { CharactersPage } from './features/characters/CharactersPage';
import { ConnectPage } from './features/connection/ConnectPage';
import { SessionProvider, useSession, useStatus } from './features/connection/session';
import { ConsolePage } from './features/console/ConsolePage';
import { GearPage } from './features/gear/GearPage';
import { GrantProvider } from './features/grants/GrantProvider';
import { InventoryPage } from './features/inventory/InventoryPage';
import { PlayerSelect } from './features/players/PlayerSelect';
import { ProfilePage } from './features/profile/ProfilePage';
import { TeamsPage } from './features/teams/TeamsPage';
import { I18nProvider, useI18n } from './i18n/i18n';
import { mockEnabled } from './mocks/enabled';
import mark from './styles/mark.svg';

const PAGES = [
  { path: '/items', feature: 'grants', label: 'navItems' },
  { path: '/inventory', feature: 'inventory', label: 'navInventory' },
  { path: '/characters', feature: 'characters', label: 'navCharacters' },
  { path: '/gear', feature: 'gear', label: 'navGear' },
  { path: '/teams', feature: 'teams', label: 'navTeams' },
  { path: '/account', feature: 'account', label: 'navAccount' },
  { path: '/profile', feature: 'profile', label: 'navProfile' },
  { path: '/console', feature: 'commands', label: 'navConsole' },
] as const;

function Shell() {
  const { t, toggle } = useI18n();
  const { session, needsToken, disconnect } = useSession();
  const connected = useStatus().isSuccess && !needsToken;
  return (
    <>
      <header className={styles.header}>
        <span className={styles.brand}><img src={mark} alt="" width="26" height="26" /> SPtool</span>
        {mockEnabled && <span className={styles.mock}>{t('mock')}</span>}
        <span className={styles.actions}>
          <NavLink to="/connect" className={styles.connection}>
            {connected ? `● ${t('connected')}` : `○ ${t('notConnected')}`}
          </NavLink>
          {connected && session.token && <button type="button" onClick={disconnect}>{t('disconnect')}</button>}
          <button type="button" onClick={toggle}>{t('switchLanguage')}</button>
        </span>
      </header>
      <Outlet />
      <footer className={styles.footer}>{t('unofficial')}</footer>
    </>
  );
}

function Workspace() {
  const { t } = useI18n();
  const features = useStatus().data?.features;
  return (
    <>
      <div className={styles.workbar}>
        <nav aria-label={t('mainNav')}>
          {PAGES.filter((page) => !features || features.includes(page.feature)).map((page) => (
            <NavLink key={page.path} to={page.path}>{t(page.label)}</NavLink>
          ))}
        </nav>
        <PlayerSelect />
      </div>
      <Outlet />
    </>
  );
}

/** ซ่อนหน้าเฉพาะเมื่อ PS บอกชัดว่าไม่รองรับ ระหว่างที่ยังไม่รู้ให้เปิดดูได้ */
function Requires({ feature, children }: { feature: string; children: ReactNode }) {
  const { t } = useI18n();
  const features = useStatus().data?.features;
  return !features || features.includes(feature) ? children : <p className="notice">{t('notSupported')}</p>;
}

export function App() {
  return (
    <I18nProvider>
      <SessionProvider>
        <GrantProvider>
          <Routes>
            <Route element={<Shell />}>
              <Route path="/connect" element={<ConnectPage />} />
              <Route element={<Workspace />}>
                <Route path="/items" element={<Requires feature="grants"><ItemsPage /></Requires>} />
                <Route path="/inventory" element={<Requires feature="inventory"><InventoryPage /></Requires>} />
                <Route path="/characters" element={<Requires feature="characters"><CharactersPage /></Requires>} />
                <Route path="/profile" element={<Requires feature="profile"><ProfilePage /></Requires>} />
                <Route path="/gear" element={<Requires feature="gear"><GearPage /></Requires>} />
                <Route path="/teams" element={<Requires feature="teams"><TeamsPage /></Requires>} />
                <Route path="/account" element={<Requires feature="account"><AccountPage /></Requires>} />
                <Route path="/console" element={<Requires feature="commands"><ConsolePage /></Requires>} />
              </Route>
              <Route path="*" element={<Navigate to="/items" replace />} />
            </Route>
          </Routes>
        </GrantProvider>
      </SessionProvider>
    </I18nProvider>
  );
}

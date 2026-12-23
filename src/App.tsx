import type { ReactNode } from 'react';
import { Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import styles from './App.module.css';
import { AccountPage } from './features/account/AccountPage';
import { BoardPage } from './features/board/BoardPage';
import { BuildPage } from './features/build/BuildPage';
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

/** เมนูหลักห้าอัน อันที่มีหลายหน้าแสดงหน้าย่อยเป็นแถวที่สอง */
const MENU = [
  { label: 'navCharacters', pages: [{ path: '/characters', feature: 'characters', label: 'navCharacters' }] },
  { label: 'navTeams', pages: [{ path: '/teams', feature: 'teams', label: 'navTeams' }] },
  {
    label: 'navItems',
    pages: [
      { path: '/items', feature: 'grants', label: 'navItems' },
      { path: '/inventory', feature: 'inventory', label: 'navInventory' },
    ],
  },
  { label: 'navAccount', pages: [{ path: '/account', feature: 'account', label: 'navAccount' }] },
  {
    label: 'navTools',
    pages: [
      { path: '/gear', feature: 'gear', label: 'navGear' },
      { path: '/profile', feature: 'profile', label: 'navProfile' },
      { path: '/console', feature: 'commands', label: 'navConsole' },
      { path: '/connect', feature: null, label: 'connectTitle' },
    ],
  },
] as const;

function Shell() {
  const { t, toggle } = useI18n();
  const { session, needsToken, disconnect } = useSession();
  const { pathname } = useLocation();
  const status = useStatus();
  const connected = status.isSuccess && !needsToken;
  const features = status.data?.features;
  const menu = MENU.map(({ label, pages }) => ({
    label,
    pages: pages.filter(({ feature }) => !feature || !features || features.includes(feature)),
  }));
  const current = menu.find(({ pages }) => pages.some(({ path }) => pathname.startsWith(path)));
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
            const [first] = pages;
            const inside = current?.label === label;
            return first && (
              <NavLink key={label} to={first.path} className={inside ? styles.current : undefined}>{t(label)}</NavLink>
            );
          })}
        </nav>
        <div className={styles.status}>
          {/* หน้าเชื่อมต่อบอกปัญหาเอง ไม่ต้องให้รายชื่อผู้เล่นฟ้องซ้ำ */}
          {pathname !== '/connect' && <PlayerSelect />}
          <NavLink to="/connect">{connected ? `● ${t('connected')}` : `○ ${t('notConnected')}`}</NavLink>
          {connected && session.token && <button type="button" className={styles.disconnect} onClick={disconnect}>{t('disconnect')}</button>}
          <button type="button" onClick={toggle}>{t('switchLanguage')}</button>
        </div>
      </header>
      {current && current.pages.length > 1 && (
        <nav className={styles.pages} aria-label={t(current.label)}>
          {current.pages.map(({ path, label }) => <NavLink key={path} to={path}>{t(label)}</NavLink>)}
        </nav>
      )}
      <Outlet />
      {!overlay && <p className={styles.footer}>{t('unofficial')}</p>}
    </div>
  );
}

/** ซ่อนหน้าเฉพาะเมื่อ PS บอกชัดว่าไม่รองรับ ระหว่างที่ยังไม่รู้ให้เปิดดูได้ */
function Requires({ feature, children }: { feature: string; children: ReactNode }) {
  const { t } = useI18n();
  const features = useStatus().data?.features;
  return !features || features.includes(feature) ? children : <main className="page"><p className="notice">{t('notSupported')}</p></main>;
}

/** หน้าแรกคือกระดานตัวละคร PS ที่ยังไม่มีข้อมูลตัวละครเปิดไปหน้าเสกของแทน */
function Home() {
  const { t } = useI18n();
  const { needsToken } = useSession();
  const status = useStatus();
  if (status.isPending && !needsToken) return <main className="page"><p role="status" className="notice">{t('loading')}</p></main>;
  return <Navigate to={status.data?.features.includes('characters') ? '/characters' : '/items'} replace />;
}

export function App() {
  return (
    <I18nProvider>
      <SessionProvider>
        <GrantProvider>
          <Routes>
            <Route element={<Shell />}>
              <Route path="/connect" element={<ConnectPage />} />
              <Route path="/items" element={<Requires feature="grants"><ItemsPage /></Requires>} />
              <Route path="/inventory" element={<Requires feature="inventory"><InventoryPage /></Requires>} />
              <Route path="/characters" element={<Requires feature="characters"><BoardPage /></Requires>} />
              <Route path="/characters/all" element={<Requires feature="characters"><CharactersPage /></Requires>} />
              <Route path="/characters/:id" element={<Requires feature="characters"><BuildPage /></Requires>} />
              <Route path="/profile" element={<Requires feature="profile"><ProfilePage /></Requires>} />
              <Route path="/gear" element={<Requires feature="gear"><GearPage /></Requires>} />
              <Route path="/teams" element={<Requires feature="teams"><TeamsPage /></Requires>} />
              <Route path="/account" element={<Requires feature="account"><AccountPage /></Requires>} />
              <Route path="/console" element={<Requires feature="commands"><ConsolePage /></Requires>} />
              <Route path="*" element={<Home />} />
            </Route>
          </Routes>
        </GrantProvider>
      </SessionProvider>
    </I18nProvider>
  );
}

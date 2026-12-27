import { HomePage } from './pages/HomePage';
import { PackPage } from './pages/PackPage';
import { PlanPage } from './pages/PlanPage';
import { PlayPage } from './pages/PlayPage';
import { PracticePage } from './pages/PracticePage';
import { ReviewPage } from './pages/ReviewPage';
import { SettingsPage } from './pages/SettingsPage';
import { StatsPage } from './pages/StatsPage';
import { VaultPage } from './pages/VaultPage';
import { href, useRoute } from './router';

/** ไอคอนเส้น (stroke) ขนาด 24 — วาดเองเพื่อไม่เพิ่ม dependency */
const ICON: Record<string, string> = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  vault: 'M4 4h4v16H4zM10 4h4v16h-4zM16.5 4.5l3.5 1-4 15-3.5-1z',
  stats: 'M4 20V10M10 20V4M16 20v-7M2 20h20',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
};

const NAV = [
  { path: '/', label: 'หน้าหลัก', match: '', icon: 'home' },
  { path: '/vault', label: 'คลัง', match: 'vault', icon: 'vault' },
  { path: '/stats', label: 'สถิติ', match: 'stats', icon: 'stats' },
  { path: '/settings', label: 'ตั้งค่า', match: 'settings', icon: 'settings' },
];

export function App() {
  const route = useRoute();
  const [section = '', param] = route.path;

  let page;
  if (section === 'vault') page = <VaultPage query={route.query} />;
  else if (section === 'pack' && param) page = <PackPage packId={param} tab={route.query.get('tab') ?? undefined} />;
  else if (section === 'review') page = <ReviewPage query={route.query} />;
  else if (section === 'play') page = <PlayPage key={route.query.toString()} query={route.query} />;
  else if (section === 'plan') page = <PlanPage />;
  else if (section === 'practice') page = <PracticePage />;
  else if (section === 'stats') page = <StatsPage />;
  else if (section === 'settings') page = <SettingsPage />;
  else page = <HomePage />;

  const active = section === 'pack' ? 'vault' : section === 'plan' ? '' : section;
  // หน้าทวน/เล่นเกมซ่อนแถบเมนู ให้พื้นที่ล่างจอเป็นของปุ่มตอบ
  const focusMode = section === 'review' || section === 'play';

  return (
    <div className={focusMode ? 'app focus' : 'app'}>
      <main className="main">{page}</main>
      {!focusMode && (
        <nav className="tabbar" aria-label="เมนูหลัก">
          {NAV.map((n) => (
            <a key={n.path} href={href(n.path)} className={active === n.match ? 'tab active' : 'tab'} aria-current={active === n.match ? 'page' : undefined}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active === n.match ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={ICON[n.icon]} />
              </svg>
              <span>{n.label}</span>
            </a>
          ))}
        </nav>
      )}
    </div>
  );
}

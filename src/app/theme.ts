/** ชุดสีพื้นหลัง — ค่าสีอยู่ใน styles.css (`:root[data-theme='…']`) */
export const THEMES = [
  { id: 'system', label: 'ตามระบบ', swatch: ['#e9eeeb', '#0e161a'] },
  { id: 'default', label: 'เขียวเทา', swatch: ['#e9eeeb', '#0a7480'] },
  { id: 'cream', label: 'ครีม', swatch: ['#f6f0e4', '#8a5a2b'] },
  { id: 'mint', label: 'มิ้นต์', swatch: ['#e3f4ec', '#13795b'] },
  { id: 'sky', label: 'ฟ้าพาสเทล', swatch: ['#e6f0fb', '#2a63a8'] },
  { id: 'pink', label: 'ชมพูพาสเทล', swatch: ['#fbecf1', '#b23a68'] },
  { id: 'lavender', label: 'ลาเวนเดอร์', swatch: ['#efebfa', '#6a4fb0'] },
  { id: 'peach', label: 'พีช', swatch: ['#fcede3', '#b5542a'] },
  { id: 'dark', label: 'มืด', swatch: ['#0e161a', '#43b9c4'] },
] as const;

export type Theme = (typeof THEMES)[number]['id'];
const THEME_KEY = 'mgv-theme';
const IDS = new Set<string>(THEMES.map((t) => t.id));

/** ค่าเก่า 'light' (ก่อนมีชุดสี) = ชุดเขียวเทาเดิม */
export function normalizeTheme(raw: string | null | undefined): Theme {
  if (raw === 'light') return 'default';
  return raw && IDS.has(raw) ? (raw as Theme) : 'system';
}

export function readTheme(): Theme {
  try {
    return normalizeTheme(localStorage.getItem(THEME_KEY));
  } catch {
    return 'system';
  }
}

export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', theme);
  // แถบสถานะของมือถือ: ตามระบบ = ค่าใน index.html (สว่าง/มืด) · เลือกเอง = สีพื้นหลังของชุดนั้น
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    const fallback = m.getAttribute('media')?.includes('dark') ? '#0e161a' : '#e9eeeb';
    m.setAttribute('content', theme === 'system' || !bg ? fallback : bg);
  });
}

export function saveTheme(theme: Theme): void {
  try {
    if (theme === 'system') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, theme);
  } catch {
    // browser storage ใช้ไม่ได้ (private mode) — ธีมยังเปลี่ยนได้ในรอบนี้
  }
}

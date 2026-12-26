import type { PausedSession } from '../../core/srs/paused';
import { usePausedSessions } from '../hooks';
import { clearPaused } from '../repo';
import { formatDate } from './ui';

/** การ์ด "ค้างไว้ x/y · เล่นต่อ" ของชุดเล่นที่ยังไม่จบ */
export function ResumeCards({ filter }: { filter?: (s: PausedSession) => boolean }) {
  const all = usePausedSessions();
  const list = (all ?? []).filter((s) => !filter || filter(s));
  if (list.length === 0) return null;
  return (
    <div className="resume-list">
      {list.map((s) => (
        <div key={s.key} className="resume-card">
          <div className="resume-text">
            <strong>⏸ ค้างไว้ {s.index}/{s.itemIds.length} ข้อ</strong>
            <span className="muted small">
              {s.label} · {formatDate(s.savedAt)}
            </span>
          </div>
          <a className="button-link primary" href={`#/play?${s.query}${s.query ? '&' : ''}resume=1`}>
            ▶ เล่นต่อ
          </a>
          <button type="button" className="link-button" onClick={() => void clearPaused(s.key)} aria-label={`ทิ้งชุดที่ค้างไว้: ${s.label}`}>
            ทิ้ง
          </button>
        </div>
      ))}
    </div>
  );
}

/** ชุดที่ค้างไว้เป็นของ pack นี้ไหม (เล่นจากหน้า pack = packs=<id>) */
export function isPackSession(s: PausedSession, packId: string): boolean {
  return new URLSearchParams(s.query).get('packs') === packId;
}

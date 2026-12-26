import { useMemo } from 'react';
import type { QueueEntry } from '../../core/srs/queue';
import type { ItemState } from '../../core/srs/model';
import { subjectLabel, vaultIndex } from '../data/vault';
import { href } from '../router';

interface Row {
  id: string;
  title: string;
  subject: string;
  due: number;
  fresh: number;
  seen: number;
  total: number;
}

/** รายชื่อ pack ที่เปิดทวนอยู่ + วันนี้มีกี่ข้อ (ดูได้โดยไม่ต้องไล่เปิดทีละ pack) */
export function EnabledPacks({ enabled, queue, states }: { enabled: string[]; queue: QueueEntry[] | undefined; states: Map<string, ItemState> | undefined }) {
  const rows = useMemo(() => {
    const today = new Map<string, { due: number; fresh: number }>();
    for (const e of queue ?? []) {
      const t = today.get(e.item.packId) ?? { due: 0, fresh: 0 };
      if (e.isNew) t.fresh++;
      else t.due++;
      today.set(e.item.packId, t);
    }
    const seen = new Map<string, number>();
    for (const [itemId, s] of states ?? []) {
      if (s.card.state === 0) continue;
      const packId = itemId.slice(0, itemId.indexOf(':'));
      seen.set(packId, (seen.get(packId) ?? 0) + 1);
    }
    const on = new Set(enabled);
    const list: Row[] = vaultIndex.packs
      .filter((p) => on.has(p.id))
      .map((p) => ({
        id: p.id,
        title: p.title,
        subject: subjectLabel(p.subject),
        due: today.get(p.id)?.due ?? 0,
        fresh: today.get(p.id)?.fresh ?? 0,
        seen: Math.min(seen.get(p.id) ?? 0, p.itemCount),
        total: p.itemCount,
      }));
    // pack ที่วันนี้มีงานขึ้นก่อน แล้วเรียงตามชื่อ
    return list.sort((a, b) => b.due + b.fresh - (a.due + a.fresh) || a.title.localeCompare(b.title, 'th'));
  }, [enabled, queue, states]);

  if (rows.length === 0) return null;
  return (
    <details className="panel enabled-packs" open>
      <summary>
        <strong>เปิดทวนอยู่ {rows.length} pack</strong>
        <span className="muted small"> · กดชื่อเพื่อเปิด pack (ปิด/เปิดทวนได้ที่สวิตช์ในหน้า pack)</span>
      </summary>
      <ul className="enabled-list">
        {rows.map((r) => (
          <li key={r.id}>
            <a href={href(`/pack/${r.id}`)} className="enabled-row">
              <span className="enabled-main">
                <span className="enabled-title">{r.title}</span>
                <span className="muted small">
                  {r.subject} · เรียนแล้ว {r.seen}/{r.total}
                </span>
                <span className="enabled-bar" aria-hidden="true">
                  <span style={{ width: `${r.total ? Math.round((r.seen / r.total) * 100) : 0}%` }} />
                </span>
              </span>
              <span className={r.due + r.fresh > 0 ? 'enabled-today' : 'enabled-today none'}>
                {r.due + r.fresh > 0 ? (
                  <>
                    <strong>{r.due + r.fresh}</strong>
                    <span className="small">
                      {r.due > 0 && `ทวน ${r.due}`}
                      {r.due > 0 && r.fresh > 0 && ' · '}
                      {r.fresh > 0 && `ใหม่ ${r.fresh}`}
                    </span>
                  </>
                ) : (
                  <span className="small">วันนี้ไม่มี</span>
                )}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}

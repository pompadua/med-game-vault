import { coverage, type PlanEntry } from '../../core/plan';
import { entryPackIds } from '../data/plan';
import { findEntry } from '../data/vault';
import { setPlanDone } from '../repo';
import { href } from '../router';
import { Badge } from './ui';

const KIND_LABEL = { read: '', review: 'ทวน', practice: 'ซ้อม' } as const;

/** 1 เรื่องในแผนอ่าน: ช่องติ๊ก + ความครอบคลุมในคลัง + ทางเข้า pack/เกม */
export function PlanRow({ entry: e, done, date }: { entry: PlanEntry; done: boolean; date?: string }) {
  const cover = coverage(e);
  const packs = entryPackIds(e);
  const mcq = packs.reduce((n, id) => n + (findEntry(id)?.countsByType.mcq ?? 0), 0);
  const play = (q: Record<string, string>) => href('/play', { mode: 'practice', packs: packs.join(','), fsrs: '1', from: 'home', ...q });
  return (
    <li className={done ? 'plan-row done' : 'plan-row'}>
      <label className="plan-check">
        {/* ซ้อมทุก pack ไม่เปิดทวนให้ทั้งคลัง — ไม่งั้นคิวจะล้น */}
        <input type="checkbox" checked={done} onChange={(ev) => void setPlanDone(e.id, ev.target.checked, e.packIds)} />
        <span className="plan-title">
          {e.title}
          {(date || KIND_LABEL[e.kind]) && <span className="muted small"> {[date, KIND_LABEL[e.kind]].filter(Boolean).join(' · ')}</span>}
        </span>
      </label>
      <div className="plan-side">
        {cover === 'none' && <Badge tone="warn">ยังไม่มีในคลัง</Badge>}
        {cover === 'partial' && <Badge tone="muted">บางส่วน · ขาด {e.missing}</Badge>}
        {!e.allPacks &&
          e.packIds.map((id) => (
            <a key={id} className="plan-link" href={href(`/pack/${id}`)}>
              {(findEntry(id)?.title ?? id).split(/:| — /)[0]}
            </a>
          ))}
      </div>
      {cover !== 'none' && (
        <div className="plan-actions">
          <a className={done ? 'chip active' : 'chip'} href={play({ flash: '1', core: '1', n: e.allPacks ? '30' : '200' })}>
            Flashcard
          </a>
          <a className="chip" href={play({ types: 'meq', n: e.allPacks ? '4' : '1' })}>
            {e.allPacks ? 'MEQ 4 เคส' : 'MEQ'}
          </a>
          {mcq > 0 && (
            <a className="chip" href={play({ types: 'mcq', n: e.allPacks ? '100' : String(mcq) })}>
              MCQ {e.allPacks ? Math.min(100, mcq) : mcq} ข้อ
            </a>
          )}
        </div>
      )}
    </li>
  );
}

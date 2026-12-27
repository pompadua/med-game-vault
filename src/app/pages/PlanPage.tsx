import { useState } from 'react';
import { coverage, planView, type PlanEntry } from '../../core/plan';
import { studyDayKey } from '../../core/srs/day';
import { PlanRow } from '../components/PlanRow';
import { formatDate } from '../components/ui';
import { dayLabel, studyPlan } from '../data/plan';
import { usePlanDone, useSettings } from '../hooks';
import { href } from '../router';

type Filter = 'all' | 'todo' | 'missing';

/** ตารางอ่านทั้งหมดจนถึงวันสอบ — ติ๊กล่วงหน้าได้ และกรองดูเรื่องที่คลังยังไม่มี */
export function PlanPage() {
  const done = usePlanDone();
  const settings = useSettings();
  const [filter, setFilter] = useState<Filter>('all');
  if (!studyPlan) return <div className="page">ยังไม่มีแผนอ่าน</div>;
  if (!done || !settings) return <div className="page">กำลังโหลด…</div>;

  const today = studyDayKey(new Date(), settings);
  const view = planView(studyPlan, done, today);
  // "ยังไม่มีในคลัง" นับเฉพาะเรื่องอ่าน — รายการทวนซ้ำเรื่องเดิม
  const lacking = studyPlan.entries.filter((e) => e.kind === 'read' && coverage(e) !== 'full');
  const match: Record<Filter, (e: PlanEntry) => boolean> = {
    all: () => true,
    todo: (e) => !done.has(e.id),
    missing: (e) => lacking.includes(e),
  };
  const byDate = new Map<string, PlanEntry[]>();
  for (const e of [...studyPlan.entries].sort((a, b) => a.date.localeCompare(b.date))) {
    if (match[filter](e)) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
  }
  const examsOn = new Map<string, string[]>();
  for (const x of studyPlan.exams) examsOn.set(x.date, [...(examsOn.get(x.date) ?? []), x.label]);

  const FILTERS: [Filter, string][] = [
    ['all', 'ทั้งหมด'],
    ['todo', `ยังไม่ติ๊ก ${studyPlan.entries.filter(match.todo).length}`],
    ['missing', `คลังยังไม่ครบ ${lacking.length}`],
  ];

  return (
    <div className="page">
      <a className="back" href={href('/')}>
        ← หน้าหลัก
      </a>
      <header className="page-head">
        <h1>ตารางอ่านสอบ</h1>
        <p className="muted small">
          อ่านแล้ว {view.read.done}/{view.read.total} เรื่อง
          {view.exams[0] && ` · เหลือ ${view.exams[0].daysLeft} วัน`} · ดึงจากปฏิทินเมื่อ {formatDate(studyPlan.syncedAt)}
        </p>
      </header>
      <div className="chips" role="group" aria-label="กรองตาราง">
        {FILTERS.map(([id, label]) => (
          <button key={id} type="button" className="chip" aria-pressed={filter === id} onClick={() => setFilter(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="stack">
        {byDate.size === 0 && <p className="empty">ไม่มีรายการ</p>}
        {[...byDate.entries()].map(([date, entries]) => (
          <section key={date} className={date === today ? 'panel plan-day today' : 'panel plan-day'}>
            <h2>
              {dayLabel(date)}
              {date === today && <span className="muted small"> วันนี้</span>}
            </h2>
            <ul className="plan-list">
              {entries.map((e) => (
                <PlanRow key={e.id} entry={e} done={done.has(e.id)} />
              ))}
            </ul>
          </section>
        ))}
        {filter === 'all' &&
          [...examsOn.entries()].map(([date, labels]) => (
            <section key={date} className="panel plan-day exam">
              <h2>{dayLabel(date)}</h2>
              <p>
                <strong>สอบ {labels.join(' + ')}</strong>
              </p>
            </section>
          ))}
      </div>
    </div>
  );
}

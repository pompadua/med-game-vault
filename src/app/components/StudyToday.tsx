import { useMemo } from 'react';
import { CORE_TYPES, corePace, planView, type PlanView } from '../../core/plan';
import { studyDayKey } from '../../core/srs/day';
import { coreTotal, dayLabel, planPackIds, studyPlan } from '../data/plan';
import { usePlanDone, type ReviewData } from '../hooks';
import { href } from '../router';
import { PlanRow } from './PlanRow';

/** ข้อสอบวันเดียวกันรวมเป็นก้อนเดียว */
function examGroups(exams: PlanView['exams']) {
  const m = new Map<string, { date: string; daysLeft: number; labels: string[] }>();
  for (const x of exams) {
    const g = m.get(x.date) ?? { date: x.date, daysLeft: x.daysLeft, labels: [] };
    g.labels.push(x.label);
    m.set(x.date, g);
  }
  return [...m.values()];
}

const CORE = new Set<string>(CORE_TYPES);

/** ส่วนบนของหน้าหลัก: นับถอยหลัง, เรื่องที่ต้องอ่านวันนี้, ข้อแกนที่ต้องเก็บ */
export function StudyToday({ data, enabled }: { data: ReviewData | undefined; enabled: string[] | undefined }) {
  const done = usePlanDone();
  const info = useMemo(() => {
    if (!studyPlan || !data || !done || !enabled) return undefined;
    const cfg = { timeZone: data.settings.timeZone, dayStartHour: data.settings.dayStartHour };
    const today = studyDayKey(new Date(), cfg);
    const view = planView(studyPlan, done, today);
    const inPlan = new Set(planPackIds);
    const parts = (itemId: string) => itemId.split(':');
    const seenIds = [...data.states.values()]
      .filter((s) => s.card.state !== 0)
      .map((s) => parts(s.id))
      .filter(([p, t]) => inPlan.has(p!) && CORE.has(t!));
    const newToday = new Set(
      data.logs
        .filter((l) => l.countsToFsrs && l.stateBefore === 0 && inPlan.has(l.packId) && CORE.has(l.type) && studyDayKey(new Date(l.reviewedAt), cfg) === today)
        .map((l) => l.itemId),
    ).size;
    const ready = planPackIds.filter((p) => enabled.includes(p));
    const readySet = new Set(ready);
    const pace = corePace({ total: coreTotal(planPackIds), seen: seenIds.length, newToday, daysLeft: view.exams[0]?.daysLeft ?? 0 });
    const readyLeft = Math.max(0, coreTotal(ready) - seenIds.filter(([p]) => readySet.has(p!)).length);
    return { today, view, pace, ready, readyLeft, newToday };
  }, [data, done, enabled]);

  if (!studyPlan) return null;
  if (!info || !done) return <section className="panel">กำลังโหลดแผนอ่าน…</section>;
  const { today, view, pace, ready, readyLeft, newToday } = info;
  if (view.finished) {
    return (
      <section className="panel">
        <strong>สอบครบตามแผนแล้ว</strong>
        <p className="muted small">
          ดึงแผนรอบใหม่ด้วยคำสั่ง /sync-plan · <a href={href('/plan')}>ดูแผนเดิม</a>
        </p>
      </section>
    );
  }

  const groups = examGroups(view.exams);
  const behind = view.read.expected - view.read.done;
  const pct = (n: number) => `${view.read.total ? Math.min(100, (100 * n) / view.read.total) : 0}%`;
  const doneToday = view.today.filter((e) => done.has(e.id)).length;
  const take = Math.min(pace.todayLeft, readyLeft);

  return (
    <div className="stack">
      <section className="panel exam-panel" aria-label="นับถอยหลังวันสอบ">
        <div className="exam-main">
          {groups[0]!.daysLeft === 0 ? (
            <p className="exam-days">วันนี้สอบ</p>
          ) : (
            <p className="exam-days">
              <span className="num">{groups[0]!.daysLeft}</span> วัน
            </p>
          )}
          <p className="muted small">
            {groups[0]!.daysLeft === 0 ? '' : 'ถึงสอบ '}
            {groups[0]!.labels.join(' + ')} · {dayLabel(groups[0]!.date)}
          </p>
        </div>
        {groups.length > 1 && (
          <ul className="exam-next">
            {groups.slice(1).map((g) => (
              <li key={g.date}>
                <strong>{g.labels.join(' + ')}</strong>
                <span className="muted small">
                  {dayLabel(g.date)} · อีก {g.daysLeft} วัน
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="plan-progress">
          <div className="plan-bar" aria-hidden="true">
            <span style={{ width: pct(view.read.done) }} />
            {view.read.expected > 0 && <i style={{ left: pct(view.read.expected) }} />}
          </div>
          <p className="small">
            อ่านแล้ว {view.read.done}/{view.read.total} เรื่อง ·{' '}
            {behind > 0 ? <strong className="danger-text">ช้ากว่าแผน {behind} เรื่อง</strong> : behind < 0 ? `เร็วกว่าแผน ${-behind} เรื่อง` : 'ตรงตามแผน'}
          </p>
        </div>
      </section>

      <section className="panel">
        <div className="plan-head">
          <h2>วันนี้ต้องอ่าน</h2>
          <span className="muted small">
            {dayLabel(today)}
            {view.today.length > 0 && ` · เสร็จ ${doneToday}/${view.today.length}`}
          </span>
        </div>
        {view.today.length === 0 ? (
          <p className="muted">วันนี้ไม่มีเรื่องในตาราง{view.overdue.length > 0 ? ' — เก็บเรื่องที่ค้างได้' : ''}</p>
        ) : (
          <ul className="plan-list">
            {view.today.map((e) => (
              <PlanRow key={e.id} entry={e} done={done.has(e.id)} />
            ))}
          </ul>
        )}
        {view.overdue.length > 0 && (
          <details className="plan-more" open={view.overdue.length <= 3}>
            <summary>
              <strong className="danger-text">ค้าง {view.overdue.length} เรื่อง</strong>
            </summary>
            <ul className="plan-list">
              {view.overdue.map((e) => (
                <PlanRow key={e.id} entry={e} done={false} date={dayLabel(e.date)} />
              ))}
            </ul>
          </details>
        )}
        {view.tomorrow.length > 0 && (
          <details className="plan-more">
            <summary>พรุ่งนี้ {view.tomorrow.length} เรื่อง: {view.tomorrow.map((e) => e.title).join(' · ')}</summary>
            <ul className="plan-list">
              {view.tomorrow.map((e) => (
                <PlanRow key={e.id} entry={e} done={done.has(e.id)} />
              ))}
            </ul>
          </details>
        )}
        <a className="button-link" href={href('/plan')}>
          ดูตารางทั้งหมด
        </a>
      </section>

      <section className="panel core-panel">
        <div>
          <h2>ข้อแกนก่อนสอบ</h2>
          <p className="small">
            {pace.left === 0 ? 'เก็บครบทุก pack แล้ว' : `เหลือ ${pace.left} ใบ · วันละ ${pace.perDay} ใบจะครบก่อนสอบ · วันนี้เก็บแล้ว ${newToday}`}
          </p>
        </div>
        {take > 0 ? (
          <a className="button-link primary" href={href('/play', { mode: 'practice', packs: ready.join(','), flash: '1', core: '1', unseen: '1', n: String(take), fsrs: '1', from: 'home' })}>
            เก็บวันนี้ {take} ใบ
          </a>
        ) : pace.todayLeft > 0 ? (
          <p className="hint">ติ๊กเรื่องที่อ่านแล้วก่อน ข้อแกนของเรื่องนั้นจะเข้าชุดนี้</p>
        ) : pace.left > 0 ? (
          <p className="hint">ครบโควตาวันนี้แล้ว</p>
        ) : null}
      </section>
    </div>
  );
}

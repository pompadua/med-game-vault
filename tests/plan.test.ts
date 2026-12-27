import { describe, expect, it } from 'vitest';
import { corePace, coverage, planErrors, planView, StudyPlan } from '../src/core/plan';
import { studyDayKey } from '../src/core/srs/day';
import { readJsonFile } from './helpers';

const plan = StudyPlan.parse({
  version: 1,
  syncedAt: '2026-12-27',
  rotation: 'med',
  exams: [
    { id: 'x-mcq', date: '2027-02-05', label: 'MCQ' },
    { id: 'x-meq', date: '2027-02-04', label: 'MEQ' },
  ],
  entries: [
    { id: 'c', date: '2026-12-28', title: 'C', kind: 'read', packIds: ['p1'], missing: 'IE' },
    { id: 'a', date: '2026-12-26', title: 'A', kind: 'read', packIds: ['p1'] },
    { id: 'b', date: '2026-12-27', title: 'B', kind: 'read', packIds: [] },
    { id: 'm', date: '2026-12-27', title: 'Mock', kind: 'practice', packIds: [], allPacks: true },
  ],
});
const ids = (l: { id: string }[]) => l.map((x) => x.id);

describe('planView', () => {
  it('แยกวันนี้ / ค้าง / พรุ่งนี้ และนับวันถึงสอบ', () => {
    const v = planView(plan, new Set(), '2026-12-27');
    expect(ids(v.today)).toEqual(['b', 'm']);
    expect(ids(v.overdue)).toEqual(['a']);
    expect(ids(v.tomorrow)).toEqual(['c']);
    expect(v.exams.map((x) => [x.id, x.daysLeft])).toEqual([['x-meq', 39], ['x-mcq', 40]]);
    expect(v.read).toEqual({ done: 0, total: 3, expected: 1 });
  });

  it('ติ๊กแล้วหายจากที่ค้าง แต่เรื่องวันนี้ยังแสดงอยู่', () => {
    const v = planView(plan, new Set(['a', 'b']), '2026-12-27');
    expect(v.overdue).toEqual([]);
    expect(ids(v.today)).toEqual(['b', 'm']);
    expect(v.read.done).toBe(2);
  });

  it('วันสอบยังนับ (0 วัน) หลังสอบครบ = finished ไม่มีวันติดลบ', () => {
    expect(planView(plan, new Set(), '2027-02-05').exams.map((x) => x.daysLeft)).toEqual([0]);
    const after = planView(plan, new Set(), '2027-02-06');
    expect(after.exams).toEqual([]);
    expect(after.finished).toBe(true);
  });

  it('อ่านหลังเที่ยงคืนยังเป็นงานของวันเดิม', () => {
    const at0130 = new Date('2026-12-27T18:30:00Z'); // 28 ธ.ค. 01:30 ไทย
    const key = studyDayKey(at0130, { timeZone: 'Asia/Bangkok', dayStartHour: 4 });
    expect(ids(planView(plan, new Set(), key).today)).toEqual(['b', 'm']);
  });

  it('เลื่อนวันแล้วติ๊กเดิมยังอยู่ (อ้างด้วย id ของเรื่อง)', () => {
    const moved = { ...plan, entries: plan.entries.map((e) => (e.id === 'a' ? { ...e, date: '2027-01-02' } : e)) };
    expect(planView(moved, new Set(['a']), '2027-01-03').overdue.some((e) => e.id === 'a')).toBe(false);
  });
});

describe('coverage / corePace', () => {
  it('ครบ บางส่วน ยังไม่มี', () => {
    expect(plan.entries.map((e) => [e.id, coverage(e)])).toEqual([['c', 'partial'], ['a', 'full'], ['b', 'none'], ['m', 'full']]);
  });
  it('ปัดขึ้น โควตาวันนี้ไม่ขยับระหว่างทำ และไม่หารศูนย์', () => {
    expect(corePace({ total: 100, seen: 0, newToday: 0, daysLeft: 39 })).toEqual({ left: 100, perDay: 3, todayLeft: 3 });
    expect(corePace({ total: 100, seen: 2, newToday: 2, daysLeft: 39 })).toEqual({ left: 98, perDay: 3, todayLeft: 1 });
    expect(corePace({ total: 10, seen: 0, newToday: 0, daysLeft: 0 })).toEqual({ left: 10, perDay: 10, todayLeft: 10 });
    expect(corePace({ total: 10, seen: 12, newToday: 0, daysLeft: 5 }).todayLeft).toBe(0);
  });
});

describe('planErrors', () => {
  it('จับ pack ที่ไม่มี, id ซ้ำ และข้อมูลส่วนตัว', () => {
    const bad = { ...plan, entries: [plan.entries[1]!, plan.entries[1]!, { ...plan.entries[2]!, title: 'B 22:15 https://x.y' }] };
    const errs = planErrors(bad, new Set());
    expect(errs.some((e) => e.includes('id ซ้ำ'))).toBe(true);
    expect(errs.some((e) => e.includes('ไม่มี pack "p1"'))).toBe(true);
    expect(errs.some((e) => e.includes('สาธารณะ'))).toBe(true);
  });
  it('แผนจริงผ่านทุกข้อ', () => {
    const real = StudyPlan.parse(readJsonFile('content/study-plan.json'));
    const packs = new Set(readJsonFile<{ packs: { id: string }[] }>('content/index.json').packs.map((p) => p.id));
    expect(planErrors(real, packs)).toEqual([]);
  });
});

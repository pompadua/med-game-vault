import { z } from 'zod';
import type { ItemType } from './items/types';
import { Slug } from './schema/pack';
import { addDaysToKey, daysBetweenKeys } from './srs/day';

/**
 * แผนอ่านสอบ (content/study-plan.json) — ดึงจากปฏิทินด้วย /sync-plan แล้วฝังในเว็บ
 * ไฟล์นี้เป็นสาธารณะ: มีได้แค่ชื่อเรื่อง วันที่ และข้อสอบ ห้ามเวร วอร์ด ชื่อคน เวลา หรือลิงก์
 */
const DateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'ต้องเป็นวันที่ YYYY-MM-DD');
const Text = z.string().trim().min(1, 'ห้ามว่าง');

export const PlanExam = z.object({ id: Slug, date: DateKey, label: Text }).strict();

export const PlanEntry = z
  .object({
    /** มาจากชื่อเรื่อง ไม่ใช่วันที่ — เลื่อนวันแล้วการติ๊กต้องยังอยู่ */
    id: Slug,
    date: DateKey,
    title: Text,
    /** read = อ่านรอบแรก, review = ทวน, practice = ซ้อมข้อสอบ */
    kind: z.enum(['read', 'review', 'practice']),
    /** pack ที่ครอบเรื่องนี้ — ว่าง = ยังไม่มีในคลัง */
    packIds: z.array(Slug),
    /** ใช้ทุก pack ของ rotation (เช่น mock exam) */
    allPacks: z.boolean().optional(),
    /** มี pack แล้วแต่ยังขาดเรื่องย่อยอะไร → ขึ้น "บางส่วน" */
    missing: Text.optional(),
  })
  .strict();

export const StudyPlan = z
  .object({
    version: z.literal(1),
    syncedAt: DateKey,
    rotation: Slug,
    exams: z.array(PlanExam),
    entries: z.array(PlanEntry),
  })
  .strict();

export type PlanExam = z.infer<typeof PlanExam>;
export type PlanEntry = z.infer<typeof PlanEntry>;
export type StudyPlan = z.infer<typeof StudyPlan>;

export type Coverage = 'full' | 'partial' | 'none';

export function coverage(e: PlanEntry): Coverage {
  if (e.allPacks) return 'full';
  if (e.packIds.length === 0) return 'none';
  return e.missing ? 'partial' : 'full';
}

export interface PlanView {
  /** ข้อสอบที่ยังไม่ผ่าน เรียงตามวัน (daysLeft 0 = วันนี้) */
  exams: (PlanExam & { daysLeft: number })[];
  today: PlanEntry[];
  /** เลยวันแล้วยังไม่ติ๊ก */
  overdue: PlanEntry[];
  tomorrow: PlanEntry[];
  /** นับเฉพาะ kind = read · expected = เรื่องที่ควรอ่านจบก่อนวันนี้ */
  read: { done: number; total: number; expected: number };
  finished: boolean;
}

export function planView(plan: StudyPlan, done: ReadonlySet<string>, today: string): PlanView {
  const byDate = [...plan.entries].sort((a, b) => a.date.localeCompare(b.date));
  const tomorrow = addDaysToKey(today, 1);
  const reads = plan.entries.filter((e) => e.kind === 'read');
  const exams = plan.exams
    .map((x) => ({ ...x, daysLeft: daysBetweenKeys(today, x.date) }))
    .filter((x) => x.daysLeft >= 0)
    .sort((a, b) => a.daysLeft - b.daysLeft);
  return {
    exams,
    today: byDate.filter((e) => e.date === today),
    overdue: byDate.filter((e) => e.date < today && !done.has(e.id)),
    tomorrow: byDate.filter((e) => e.date === tomorrow),
    read: {
      done: reads.filter((e) => done.has(e.id)).length,
      total: reads.length,
      expected: reads.filter((e) => e.date < today).length,
    },
    finished: exams.length === 0,
  };
}

/** "ข้อแกน": เก็บชุดนี้ให้ครบก่อนสอบ แล้วค่อยเก็บรายละเอียด (ทั้งคลังทวนไม่ทัน) */
export const CORE_TYPES = ['rule', 'signature', 'counter', 'trapPair'] as const satisfies readonly ItemType[];

/** ต้องเก็บข้อแกนใหม่วันละกี่ใบถึงจะครบก่อนวันสอบ — โควตาของวันคงที่ ไม่ลดระหว่างที่ทำ */
export function corePace(i: { total: number; seen: number; newToday: number; daysLeft: number }): { left: number; perDay: number; todayLeft: number } {
  const left = Math.max(0, i.total - i.seen);
  const perDay = Math.ceil((left + i.newToday) / Math.max(1, i.daysLeft));
  return { left, perDay, todayLeft: Math.min(left, Math.max(0, perDay - i.newToday)) };
}

const PRIVATE = /https?:|@|อ\.|เวร|วอร์ด|ward|\d{1,2}[:.]\d{2}/i;

/** ปัญหาที่ validate ต้องหยุด: id ซ้ำ, pack ที่ไม่มีจริง, ข้อมูลส่วนตัวหลุดเข้าไฟล์สาธารณะ */
export function planErrors(plan: StudyPlan, packIds: ReadonlySet<string>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const x of [...plan.exams, ...plan.entries]) {
    if (seen.has(x.id)) out.push(`${x.id}: id ซ้ำ`);
    seen.add(x.id);
  }
  for (const e of plan.entries) {
    for (const p of e.packIds) if (!packIds.has(p)) out.push(`${e.id}: ไม่มี pack "${p}" ในคลัง`);
    if (e.missing && e.packIds.length === 0) out.push(`${e.id}: มี missing แต่ไม่มี packIds`);
  }
  for (const t of [...plan.exams.map((x) => x.label), ...plan.entries.flatMap((e) => [e.title, e.missing ?? ''])]) {
    if (PRIVATE.test(t)) out.push(`"${t}": ดูเหมือนมีเวลา/เวร/ชื่อคน/ลิงก์ — ไฟล์นี้เป็นสาธารณะ`);
  }
  return out;
}

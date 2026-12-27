import planJson from '../../../content/study-plan.json';
import { CORE_TYPES, StudyPlan, type PlanEntry } from '../../core/plan';
import { vaultIndex } from './vault';

/** แผนไม่ผ่าน schema = ไม่แสดงแผน (validate จับไว้ก่อนแล้ว) แต่แอปส่วนอื่นต้องยังใช้ได้ */
const parsed = StudyPlan.safeParse(planJson);
export const studyPlan: StudyPlan | undefined = parsed.success ? parsed.data : undefined;

/** pack ของ rotation ในแผน */
export const planPackIds: string[] = studyPlan ? vaultIndex.packs.filter((p) => p.rotation === studyPlan!.rotation).map((p) => p.id) : [];

export function entryPackIds(e: PlanEntry): string[] {
  return e.allPacks ? planPackIds : e.packIds;
}

/** จำนวนข้อแกนต่อ pack จาก index (ไม่ต้องโหลดเนื้อหา pack) */
export function coreTotal(packIds: readonly string[]): number {
  const on = new Set(packIds);
  return vaultIndex.packs.filter((p) => on.has(p.id)).reduce((sum, p) => sum + CORE_TYPES.reduce((s, t) => s + (p.countsByType[t] ?? 0), 0), 0);
}

export function dayLabel(key: string): string {
  return new Date(`${key}T00:00:00`).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' });
}

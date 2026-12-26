import { z } from 'zod';
import type { ReviewItem } from '../items/types';

/**
 * ชุดเล่นที่ค้างไว้ (pause / ออกกลางคัน) — เก็บใน IndexedDB kv key `paused:<key>`
 * ข้อที่ตอบไปแล้วถูกบันทึก review log ทันทีอยู่แล้ว ตรงนี้เก็บแค่ "จะเล่นต่อจากตรงไหน"
 */
export const PausedSession = z.object({
  key: z.string(),
  /** query ของ /play ที่ใช้เปิดชุดนี้ (ไม่มี seed/resume) */
  query: z.string(),
  label: z.string(),
  itemIds: z.array(z.string()),
  /** ข้อถัดไปที่ยังไม่ได้ตอบ */
  index: z.number().int().min(0),
  results: z.array(z.object({ itemId: z.string(), grade: z.number().int().min(1).max(4) })),
  /** เวลาที่ใช้ไปแล้ว (ไม่นับช่วงที่ pause) — boss ใช้เทียบกับเวลาจำกัด */
  elapsedMs: z.number().min(0),
  savedAt: z.string(),
});
export type PausedSession = z.infer<typeof PausedSession>;

const VOLATILE = new Set(['seed', 'resume']);

/** key ของชุดเล่นจาก query: เรียง param และตัดค่าที่ไม่เกี่ยวกับ "ชุดไหน" ออก */
export function sessionKey(query: URLSearchParams): string {
  return [...query.entries()]
    .filter(([k]) => !VOLATILE.has(k))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
}

/** item ของชุดที่ค้างไว้ตามลำดับเดิม — ข้ามข้อที่ถูกลบ/retire ไปแล้วหลัง pause */
export function resumeItems(itemIds: string[], pool: ReviewItem[]): ReviewItem[] {
  const byId = new Map(pool.filter((i) => !i.retired).map((i) => [i.id, i]));
  return itemIds.flatMap((id) => {
    const it = byId.get(id);
    return it ? [it] : [];
  });
}

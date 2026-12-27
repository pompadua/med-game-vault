import { describe, expect, it } from 'vitest';
import { findGame } from '../src/core/games/lookup';
import { scoreMeq } from '../src/core/games/score';
import { extractItems } from '../src/core/items/extract';
import { migratePack } from '../src/core/schema/migrate';
import { Pack } from '../src/core/schema/pack';
import { gradeMeq } from '../src/core/srs/grading';
import type { ReviewLogEntry } from '../src/core/srs/model';
import { buildQueue } from '../src/core/srs/queue';
import { applyGrade, makeScheduler } from '../src/core/srs/scheduler';
import { DEFAULT_SETTINGS } from '../src/core/srs/settings';
import { validatePack } from '../src/core/validate';
import { readJsonFile, samplePack, taxonomy } from './helpers';

const raw = () => structuredClone(readJsonFile<any>('tests/fixtures/demo-all-modes.json'));
const demo = Pack.parse(migratePack(raw()));
const item = extractItems(demo).find((i) => i.type === 'meq')!;
const g = (earned: number, elapsedSeconds = 100) => gradeMeq({ earned, total: 100, elapsedSeconds, targetSeconds: 1800 });

describe('MEQ', () => {
  it('เกณฑ์เกรดตามร้อยละ และเกินเวลาได้ไม่เกิน Hard', () => {
    expect([49, 50, 69, 70, 84, 85].map((x) => g(x))).toEqual([1, 2, 2, 3, 3, 4]);
    expect(g(100, 1801)).toBe(2);
    expect(g(10, 1801)).toBe(1);
  });

  it('รวมคะแนนเฉพาะข้อที่ติ๊ก แยกตามตอน (id ซ้ำข้ามตอนได้)', () => {
    const s = scoreMeq(demo.games.meq![0]!, new Set(['p1.a', 'p3.a']));
    expect(s.parts.map((p) => p.earned)).toEqual([2, 0, 3]);
    expect([s.earned, s.total]).toEqual([5, 10]);
  });

  it('เป็น review item แบบยาว และหาเกมกลับเจอ', () => {
    expect(item.id).toBe(`${demo.meta.id}:meq:demo-meq`);
    expect(item.long).toBe(true);
    expect(item.kind).toBe('puzzle');
    expect(findGame(demo, item)?.mode).toBe('meq');
  });

  it('migration 4 → 5 ไม่เปลี่ยน item เดิม', () => {
    const v4 = raw();
    delete v4.games.meq;
    v4.meta.schemaVersion = 4;
    const items = extractItems(Pack.parse(migratePack(v4)));
    const now = extractItems(demo).filter((i) => i.type !== 'meq');
    expect(items.map((i) => [i.id, i.contentHash])).toEqual(now.map((i) => [i.id, i.contentHash]));
  });

  it('ทำแล้ววันนี้ไม่กลับมาในวันเดียวกัน แม้ได้ Again', () => {
    const scheduler = makeScheduler(DEFAULT_SETTINGS);
    const at = new Date('2026-12-28T05:00:00Z');
    const { state } = applyGrade(scheduler, item, undefined, 1, at, 6);
    const log = { itemId: item.id, packId: item.packId, type: 'meq', reviewedAt: at.toISOString(), countsToFsrs: true, stateBefore: 0 } as ReviewLogEntry;
    const run = (now: Date, todayLogs: ReviewLogEntry[]) =>
      buildQueue({ items: [item], states: new Map([[item.id, state]]), enabledPacks: new Set([item.packId]), todayLogs, now, settings: DEFAULT_SETTINGS, scheduler });
    const later = run(new Date('2026-12-28T07:00:00Z'), [log]);
    expect(later.queue).toHaveLength(0);
    expect(later.laterToday).toHaveLength(0);
    expect(run(new Date('2026-12-29T05:00:00Z'), []).queue).toHaveLength(1);
  });

  it('validator: บังคับมี MEQ, แหล่งอ้างอิงต้องมีจริง, เตือนตัวเลขที่ไม่มีใน pack', () => {
    expect(validatePack(samplePack(), { taxonomy, requireMeq: true }).errors.some((e) => e.includes('games.meq'))).toBe(true);
    expect(validatePack(samplePack(), { taxonomy }).errors).toEqual([]);
    const bad = raw();
    bad.games.meq[0].sourceIds = ['nope'];
    bad.games.meq[0].parts[0].keyPoints[0].text = 'ให้ยา 98765 mg';
    const r = validatePack(bad, { taxonomy });
    expect(r.errors.some((e) => e.includes('nope'))).toBe(true);
    expect(r.warnings.some((w) => w.includes('98765'))).toBe(true);
  });
});

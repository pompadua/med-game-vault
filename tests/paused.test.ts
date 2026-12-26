import { describe, expect, it } from 'vitest';
import { extractItems } from '../src/core/items/extract';
import { Pack } from '../src/core/schema/pack';
import { PausedSession, resumeItems, sessionKey } from '../src/core/srs/paused';
import { samplePack } from './helpers';

const items = extractItems(Pack.parse(samplePack()));

describe('sessionKey', () => {
  it('ไม่ขึ้นกับลำดับ param และตัด seed/resume ออก', () => {
    const a = sessionKey(new URLSearchParams('mode=practice&packs=x&types=guessWho&seed=1'));
    const b = sessionKey(new URLSearchParams('types=guessWho&resume=1&packs=x&mode=practice&seed=99'));
    expect(a).toBe(b);
  });
  it('ชุดต่างกันได้ key ต่างกัน', () => {
    expect(sessionKey(new URLSearchParams('packs=x&types=mcq'))).not.toBe(sessionKey(new URLSearchParams('packs=x&types=guessWho')));
  });
});

describe('resumeItems', () => {
  it('คงลำดับเดิมและข้าม item ที่ไม่มีแล้วหรือถูก retire', () => {
    const [a, b, c] = items;
    const retired = { ...c!, retired: true };
    const pool = [b!, a!, retired];
    const out = resumeItems(['missing:id', a!.id, c!.id, b!.id], pool);
    expect(out.map((i) => i.id)).toEqual([a!.id, b!.id]);
  });
});

describe('PausedSession schema', () => {
  it('รับข้อมูลที่บันทึกไว้ และปฏิเสธ index ติดลบ', () => {
    const s = { key: 'k', query: 'packs=x', label: 'x', itemIds: ['a'], index: 0, results: [{ itemId: 'a', grade: 3 }], elapsedMs: 10, savedAt: '2026-12-26T00:00:00.000Z' };
    expect(PausedSession.parse(s)).toEqual(s);
    expect(PausedSession.safeParse({ ...s, index: -1 }).success).toBe(false);
  });
});

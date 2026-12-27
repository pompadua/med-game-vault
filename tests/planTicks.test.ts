import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { VaultDB } from '../src/app/db';
import { exportAll, importMerge, setPlanDone } from '../src/app/repo';

let n = 0;
let a: VaultDB;
let b: VaultDB;
beforeEach(() => {
  a = new VaultDB(`ticks-a-${n}`);
  b = new VaultDB(`ticks-b-${n++}`);
});
afterEach(async () => {
  await a.delete();
  await b.delete();
});
const t = (h: number) => new Date(Date.UTC(2026, 11, 27, h));

describe('ติ๊กแผนอ่าน', () => {
  it('ติ๊ก = เปิดทวน pack · เอาติ๊กออก = ไม่ปิดทวน', async () => {
    await setPlanDone('hf', true, ['p1', 'p2'], t(1), a);
    expect((await a.packPrefs.toArray()).map((p) => [p.packId, p.enabled])).toEqual([['p1', true], ['p2', true]]);
    await setPlanDone('hf', false, ['p1', 'p2'], t(2), a);
    expect((await a.planTicks.get('hf'))?.done).toBe(false);
    expect((await a.packPrefs.get('p1'))?.enabled).toBe(true);
  });

  it('ติดไปกับไฟล์สำรอง และ merge เลือกอันที่แก้ล่าสุด', async () => {
    await setPlanDone('hf', true, [], t(1), a);
    await setPlanDone('ekg', true, [], t(1), a);
    await setPlanDone('ekg', false, [], t(3), b);
    await importMerge(JSON.parse(JSON.stringify(await exportAll(t(4), a))), b);
    expect((await b.planTicks.toArray()).map((x) => [x.entryId, x.done])).toEqual([['ekg', false], ['hf', true]]);
  });

  it('ไฟล์สำรองรุ่นก่อนที่ไม่มี planTicks ยัง import ได้และไม่ลบติ๊ก', async () => {
    const old = JSON.parse(JSON.stringify(await exportAll(t(1), a)));
    delete old.planTicks;
    await setPlanDone('hf', true, [], t(2), b);
    await importMerge(old, b);
    expect((await b.planTicks.get('hf'))?.done).toBe(true);
  });
});

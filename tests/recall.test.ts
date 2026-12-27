import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { extractItems } from '../src/core/items/extract';
import { hideName, isBlank, recallCounter, recallErratum, recallExploit, recallFact, recallFront, recallRule, recallSignature, recallVersus, type Recall } from '../src/core/items/recall';
import { Pack } from '../src/core/schema/pack';

/** ช่องว่างเป็น [..] */
const show = (r: Recall) => r.lines.map((l) => `${l.label ? `<${l.label}> ` : ''}${l.parts.map((p) => (isBlank(p) ? `[${p.blank}]` : p)).join('')}`);

describe('การ์ด ถ้า → แล้ว', () => {
  it('กฎ: ตัวอย่าง "X → Y" เป็นบรรทัดละข้อ และเฉลยมีตัวกฎ', () => {
    const r = recallRule('กฎเต็ม', ['A ยาว → hemophilia', 'neb ได้ผล → croup · ไม่ได้ผล → tracheitis', 'ข้อความเฉย ๆ']);
    expect(show(r)).toEqual(['<ถ้า> A ยาว → [hemophilia]', '<ถ้า> neb ได้ผล → [croup]', '<ถ้า> ไม่ได้ผล → [tracheitis]']);
    expect(r.note).toContain('หลัก: กฎเต็ม');
    expect(r.note).toContain('ข้อความเฉย ๆ');
  });

  it('ไม่ตัดกลางวงเล็บ และไม่จับ L→R shunt เป็นลูกศร', () => {
    expect(show(recallRule('r', ['L→R shunt ใหญ่ (นาน → แย่) → Eisenmenger']))).toEqual(['<ถ้า> L→R shunt ใหญ่ (นาน → แย่) → [Eisenmenger]']);
  });

  it('ถ้าเจอ → คิดถึงอะไร → ทำอะไร แยกสองช่อง', () => {
    expect(show(recallExploit({ ifSee: 'ปวดหัวทันที', think: 'SAH → CT NC → LP' }))).toEqual(['<ถ้าเจอ> ปวดหัวทันที', '<คิดถึง> [SAH] → [CT NC → LP]']);
  });

  it('อาการ → โรค: ชื่อโรคไม่หลุดในคำใบ้', () => {
    const r = recallSignature({ name: 'Kawasaki disease (KD)', who: 'เด็กเล็ก สงสัย KD', signature: 'ไข้ ≥ 5 วัน เข้าได้กับ Kawasaki disease' });
    expect(show(r)).toEqual(['<ถ้าเจอ> ไข้ ≥ 5 วัน เข้าได้กับ …', '<ใน> เด็กเล็ก สงสัย …', '<คิดถึง> [Kawasaki disease (KD)]']);
    expect(hideName('MSSA', 'Staph (MS)')).toBe('MSSA');
  });
});

describe('ข้อความเว้นคำตอบ', () => {
  it('การรักษา: เงื่อนไขและ "ห้าม" เป็นคำใบ้ และเกิน 4 ช่องไปอยู่ใน note', () => {
    const r = recallCounter('X', 'ยา A · HT → ยา B · เสริม C · เสริม D · ห้าม NSAID');
    expect(show(r)).toEqual(['<ถ้าเป็น> X', '<ทำ> [ยา A]', 'HT → [ยา B]', '[เสริม C]', 'ห้าม [NSAID]']);
    expect(r.note).toBe('เพิ่มเติม: เสริม D');
  });

  it('จุดแยกโรค: หัวข้อ + เงื่อนไขเป็นคำใบ้, ชื่อโรคนำหน้าไม่ถูกซ่อน', () => {
    expect(show(recallVersus('TOF', 'TA', 'EKG: RAD + RVH = TOF · left axis = TA')).slice(1)).toEqual(['<ดูที่> EKG: RAD + RVH = [TOF]', 'left axis = [TA]']);
    expect(show(recallVersus('SVT', 'Heart block', 'SVT เร็วมาก')).slice(1)).toEqual(['<ดูที่> SVT [เร็วมาก]']);
  });

  it('ข้อยกเว้น: "ส่วนใหญ่" ไม่ถูกตัด และถ้าเว้นหมดให้กฎปกติเป็นคำใบ้', () => {
    expect(show(recallErratum('vWD ส่วนใหญ่ aPTT ปกติ — ส่ง vWF panel', 'กฎ'))).toEqual(['<ข้อยกเว้น> vWD ส่วนใหญ่ aPTT ปกติ — [ส่ง vWF panel]']);
    expect(show(recallErratum('ทารกตัวเหลือง', 'กฎเดิม'))).toEqual(['<ปกติ> กฎเดิม', '<ข้อยกเว้น> [ทารกตัวเหลือง]']);
  });

  it('ค่าจำ: เว้นเฉพาะตัวเลขพร้อมหน่วย, ไม่จับเลขในชื่อ', () => {
    expect(show(recallFact('เกณฑ์', 'Severe < 1% · mild MVA ≤ 1.5 cm²')).slice(1)).toEqual(['Severe [< 1%]', 'mild MVA [≤ 1.5 cm²]']);
    expect(show(recallFact('q', 'Parvovirus B19')).slice(1)).toEqual(['[Parvovirus B19]']);
    expect(show(recallFact('q', '< 27 kg: 600,000 U · ≥ 27 kg: 1,200,000 U')).slice(1)).toEqual(['< 27 kg: [600,000 U]', '≥ 27 kg: [1,200,000 U]']);
    // ถามว่าทำอะไร → ตัวยาต้องไม่โผล่
    expect(show(recallFact('ITP เลือดออกรุนแรง ทำอะไร', 'IVIG 1 g/kg + steroid')).slice(1)).toEqual(['[IVIG 1 g/kg + steroid]']);
    expect(show(recallFact('OP เท่าไร', '≥ 25 cmH₂O → ระบาย')).slice(1)).toEqual(['[≥ 25 cmH₂O → ระบาย]']);
  });
});

describe('ทุก pack จริง', () => {
  const root = 'content/packs';
  const packs = readdirSync(root).flatMap((d) => readdirSync(join(root, d)).map((f) => Pack.parse(JSON.parse(readFileSync(join(root, d, f), 'utf8')))));
  const items = packs.flatMap(extractItems).filter((i) => i.kind === 'memory' && !i.retired);

  it('ทุกใบมีทั้งคำใบ้และช่องว่าง และไม่มีคำศัพท์เกมในหน้าการ์ด', () => {
    expect(items.length).toBeGreaterThan(3000);
    for (const it of items) {
      const parts = it.recall!.lines.flatMap((l) => l.parts);
      expect(parts.some((p) => isBlank(p) && p.blank.length > 0), it.id).toBe(true);
      expect(parts.some((p) => !isBlank(p) && p.trim().length > 0), it.id).toBe(true);
      expect(recallFront(it.recall!), it.id).not.toMatch(/signature move|Trap pair|decider/i);
    }
  });

  it('อาการ → โรค: คำใบ้ไม่มีชื่อโรคเต็ม', () => {
    for (const it of items.filter((i) => i.type === 'signature')) {
      const name = it.context!.replace(/\s*\([^)]*\)/g, '').trim();
      expect(hideName(it.front!, name), it.id).toBe(it.front);
    }
  });
});

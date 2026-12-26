import { describe, expect, it } from 'vitest';
import { diagramErrors, layoutDiagram, wrapText } from '../src/core/diagram';
import { extractItems } from '../src/core/items/extract';
import { Pack, type Diagram } from '../src/core/schema/pack';
import { samplePack } from './helpers';

const flow: Diagram = {
  nodes: [
    { id: 'start', label: 'เหนื่อย ขาบวม', tone: 'start' },
    { id: 'echo', label: 'Echo: LVEF ≤ 40%?', tone: 'decision' },
    { id: 'hfref', label: 'HFrEF → เริ่มยา 4 เสา', tone: 'ok' },
    { id: 'hfpef', label: 'HFpEF', tone: 'step' },
  ],
  edges: [
    { from: 'start', to: 'echo' },
    { from: 'echo', to: 'hfref', label: 'ใช่' },
    { from: 'echo', to: 'hfpef', label: 'ไม่' },
  ],
};

describe('diagramErrors', () => {
  it('แผนภาพที่ถูกต้องไม่มี error', () => {
    expect(diagramErrors(flow, new Set())).toEqual([]);
  });
  it('จับ edge ชี้ node ที่ไม่มี, id ซ้ำ, cardId ที่ไม่มี, กล่องลอย', () => {
    const bad: Diagram = {
      nodes: [...flow.nodes, { id: 'echo', label: 'ซ้ำ' }, { id: 'lonely', label: 'ไม่มีลูกศร', cardId: 'no-such-card' }],
      edges: [...flow.edges, { from: 'start', to: 'ghost' }],
    };
    const errs = diagramErrors(bad, new Set(['hfref-card']));
    expect(errs.some((e) => e.includes('ซ้ำ: echo'))).toBe(true);
    expect(errs.some((e) => e.includes('ghost'))).toBe(true);
    expect(errs.some((e) => e.includes('no-such-card'))).toBe(true);
    expect(errs.some((e) => e.includes('lonely') && e.includes('ไม่มีลูกศร'))).toBe(true);
  });
});

describe('layoutDiagram', () => {
  it('ได้ตำแหน่งครบทุกกล่อง ไม่มีกล่องทับกัน และลูกศรมีจุด', () => {
    const l = layoutDiagram(flow);
    expect(l.nodes).toHaveLength(4);
    expect(l.width).toBeGreaterThan(0);
    for (const a of l.nodes)
      for (const b of l.nodes) {
        if (a === b) continue;
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap, `${a.id} ทับ ${b.id}`).toBe(false);
      }
    expect(l.edges.every((e) => e.points.length >= 2)).toBe(true);
    expect(l.edges[1]!.label).toEqual(['ใช่']);
  });
  it('direction right วางซ้ายไปขวา', () => {
    const l = layoutDiagram({ ...flow, direction: 'right' });
    const x = (id: string) => l.nodes.find((n) => n.id === id)!.x;
    expect(x('echo')).toBeGreaterThan(x('start'));
  });
});

describe('wrapText', () => {
  it('ตัดข้อความยาวเป็นหลายบรรทัด และภาษาไทยไม่เว้นวรรคก็ตัดได้', () => {
    expect(wrapText('สั้น')).toEqual(['สั้น']);
    expect(wrapText('ภาวะหัวใจล้มเหลวชนิดที่การบีบตัวของหัวใจห้องล่างซ้ายลดลงอย่างชัดเจน').length).toBeGreaterThan(1);
  });
});

describe('diagram ไม่กระทบ contentHash', () => {
  it('เพิ่ม diagram ให้เกม → hash ของ item เดิมเท่าเดิม', () => {
    const base = samplePack();
    const before = extractItems(Pack.parse(base));
    const withDiagram = structuredClone(base);
    for (const list of Object.values(withDiagram.games) as { diagram?: Diagram }[][]) for (const g of list) g.diagram = flow;
    withDiagram.rulebook.diagrams = [{ id: 'overview', title: 'ภาพรวม', ...flow }];
    const after = extractItems(Pack.parse(withDiagram));
    expect(after.map((i) => [i.id, i.contentHash])).toEqual(before.map((i) => [i.id, i.contentHash]));
  });
});

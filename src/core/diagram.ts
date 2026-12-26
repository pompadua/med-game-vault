import { Graph, layout } from '@dagrejs/dagre';
import type { Diagram } from './schema/pack';

/** ข้อผิดพลาดเชิงโครงสร้างของแผนภาพ (zod ตรวจรูปแบบแล้ว ตรงนี้ตรวจการอ้างอิงข้ามกัน) */
export function diagramErrors(d: Diagram, cardIds: Set<string>): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const n of d.nodes) {
    if (ids.has(n.id)) errors.push(`node id ซ้ำ: ${n.id}`);
    ids.add(n.id);
    if (n.cardId && !cardIds.has(n.cardId)) errors.push(`node ${n.id} อ้าง cardId ที่ไม่มี: ${n.cardId}`);
  }
  d.edges.forEach((e, i) => {
    if (!ids.has(e.from)) errors.push(`edge #${i + 1} from ไม่มี node: ${e.from}`);
    if (!ids.has(e.to)) errors.push(`edge #${i + 1} to ไม่มี node: ${e.to}`);
    if (e.from === e.to) errors.push(`edge #${i + 1} ชี้กลับหาตัวเอง: ${e.from}`);
  });
  const linked = new Set(d.edges.flatMap((e) => [e.from, e.to]));
  for (const n of d.nodes) if (!linked.has(n.id)) errors.push(`node ${n.id} ไม่มีลูกศรเชื่อม`);
  return errors;
}

// ---------- layout ----------

const FONT_PX = 13;
const LINE_H = 18;
const PAD_X = 12;
const PAD_Y = 9;
const MAX_TEXT_W = 168;
const EDGE_FONT_PX = 11.5;

/** สระ/วรรณยุกต์ไทยที่ซ้อนบนล่าง ไม่กินความกว้าง */
const THAI_MARK = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/;

/** ประมาณความกว้างข้อความ (px) โดยไม่ต้องใช้ DOM — ใช้ได้ทั้งในแอปและใน test */
export function textWidth(text: string, px = FONT_PX): number {
  let w = 0;
  for (const ch of text) {
    if (THAI_MARK.test(ch)) continue;
    if (/[\u0E00-\u0E7F]/.test(ch)) w += 0.56;
    else if (/[A-Z0-9%≥≤→←↑↓]/.test(ch)) w += 0.62;
    else if (ch === ' ') w += 0.3;
    else w += 0.52;
  }
  return w * px;
}

/** ตัดบรรทัดตามช่องว่าง (และตัดคำยาวเกินกลางคำ) ให้แต่ละบรรทัดกว้างไม่เกิน max */
export function wrapText(text: string, max = MAX_TEXT_W, px = FONT_PX): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (textWidth(next, px) <= max) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      // คำเดียวยาวเกินบรรทัด (ภาษาไทยไม่เว้นวรรค) → ตัดทีละตัวอักษร ไม่แยกสระออกจากพยัญชนะ
      let chunk = '';
      for (const ch of word) {
        if (!THAI_MARK.test(ch) && chunk && textWidth(chunk + ch, px) > max) {
          lines.push(chunk);
          chunk = '';
        }
        chunk += ch;
      }
      line = chunk;
    }
    if (line) lines.push(line);
  }
  return lines.length ? lines : [''];
}

export interface LaidOutNode {
  id: string;
  /** มุมซ้ายบน */
  x: number;
  y: number;
  w: number;
  h: number;
  lines: string[];
}
export interface LaidOutEdge {
  from: string;
  to: string;
  points: { x: number; y: number }[];
  label?: string[];
  /** กึ่งกลางป้ายบนลูกศร */
  lx?: number;
  ly?: number;
}
export interface DiagramLayout {
  width: number;
  height: number;
  nodes: LaidOutNode[];
  edges: LaidOutEdge[];
}

/** จัดตำแหน่งกล่องและลูกศรด้วย dagre (ไม่ต้องใช้ DOM) */
export function layoutDiagram(d: Diagram): DiagramLayout {
  const g = new Graph({ multigraph: true });
  g.setGraph({ rankdir: d.direction === 'right' ? 'LR' : 'TB', nodesep: 22, ranksep: 38, edgesep: 14, marginx: 6, marginy: 6 });
  g.setDefaultEdgeLabel(() => ({}));
  const lines = new Map<string, string[]>();
  for (const n of d.nodes) {
    const ls = wrapText(n.label);
    lines.set(n.id, ls);
    const w = Math.max(72, Math.ceil(Math.max(...ls.map((l) => textWidth(l)))) + 2 * PAD_X);
    g.setNode(n.id, { width: w, height: ls.length * LINE_H + 2 * PAD_Y });
  }
  const edgeLabels: (string[] | undefined)[] = [];
  d.edges.forEach((e, i) => {
    const label = e.label ? wrapText(e.label, 120, EDGE_FONT_PX) : undefined;
    edgeLabels.push(label);
    const lw = label ? Math.ceil(Math.max(...label.map((l) => textWidth(l, EDGE_FONT_PX)))) + 8 : 0;
    g.setEdge(e.from, e.to, label ? { width: lw, height: label.length * 15 + 4, labelpos: 'c' } : {}, `e${i}`);
  });
  layout(g);

  const nodes: LaidOutNode[] = d.nodes.map((n) => {
    const v = g.node(n.id);
    return { id: n.id, x: v.x - v.width / 2, y: v.y - v.height / 2, w: v.width, h: v.height, lines: lines.get(n.id) ?? [] };
  });
  const edges: LaidOutEdge[] = d.edges.map((e, i) => {
    const v = g.edge({ v: e.from, w: e.to, name: `e${i}` });
    const label = edgeLabels[i];
    return { from: e.from, to: e.to, points: v?.points ?? [], label, lx: label ? v?.x : undefined, ly: label ? v?.y : undefined };
  });
  const graph = g.graph();
  return { width: Math.ceil(graph.width ?? 0), height: Math.ceil(graph.height ?? 0), nodes, edges };
}

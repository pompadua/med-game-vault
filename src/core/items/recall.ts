/**
 * การ์ดทวนแบบ "ถ้า… → แล้ว…" และข้อความเว้นคำตอบ
 * สร้างจากข้อความเดิมใน pack ทั้งหมด (ไม่แต่งเนื้อหาเพิ่ม) และไม่เกี่ยวกับ contentHash — ปรับวิธีตัดได้โดย progress ไม่หาย
 */
export type RecallPart = string | { blank: string };

export interface RecallLine {
  /** คำนำหน้าบรรทัด เช่น "ถ้า" "แล้ว" */
  label?: string;
  parts: RecallPart[];
}

export interface Recall {
  lines: RecallLine[];
  /** แสดงหลังเปิดครบ: หลักคิด/ข้อยกเว้น */
  note?: string;
}

/** มากกว่านี้จำไม่ไหวในใบเดียว — ที่เกินไปแสดงใน note หลังเปิดคำตอบ */
export const MAX_BLANKS = 4;

const blank = (s: string): RecallPart => ({ blank: s.trim() });
export const isBlank = (p: RecallPart): p is { blank: string } => typeof p !== 'string';

/** แบ่งข้อความตามตัวคั่น โดยไม่ตัดกลางวงเล็บ */
function splitTop(text: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if ('([“'.includes(ch)) depth++;
    else if (')]”'.includes(ch)) depth = Math.max(0, depth - 1);
    else if (depth === 0 && text.startsWith(sep, i)) {
      out.push(text.slice(from, i));
      from = i + sep.length;
      i = from - 1;
    }
  }
  out.push(text.slice(from));
  return out.map((s) => s.trim()).filter(Boolean);
}

/** ตัวคั่นแรกสุดนอกวงเล็บ → [ซ้าย, ตัวคั่น, ขวา] */
function cut(text: string, seps: readonly string[]): [string, string, string] | undefined {
  let best: [string, string, string] | undefined;
  for (const sep of seps) {
    const left = splitTop(text, sep)[0];
    if (left === undefined || left === text.trim()) continue;
    const at = text.indexOf(sep, text.indexOf(left) + left.length);
    const right = at < 0 ? '' : text.slice(at + sep.length).trim();
    if (!right || (best && best[0].length <= left.length)) continue;
    best = [left, sep.trim(), right];
  }
  return best;
}

/** มีช่องว่างสองข้างเสมอ เพื่อไม่จับ "L→R shunt" */
const ARROW = ' → ';
const STRUCTURE = [ARROW, ' = ', ': ', ' — '] as const;
/** คำเชื่อมที่ส่วนหลังคือผล/สิ่งที่ต้องทำ */
const CUES = ['ทำให้', 'คิดถึง', ' คือ', ' ต้อง', ' ห้าม', ' ไม่ใช่', ' จึง', ' ได้แก่', 'แยกด้วย'] as const;
/** ใช้กับประโยคบรรยาย (ข้อยกเว้น, จุดแยกโรค) ที่ส่วนหน้าไม่ใช่คำตอบเอง */
const SOFT_CUES = [...CUES, ' มี', ' ไม่มี', 'แต่', 'ให้', 'ไม่ได้', ' เป็น', ' อาจ'] as const;

/** ช่องที่ยาวกว่านี้จำเป็นคำต่อคำไม่ได้ — ลองตัดที่คำเชื่อมถัดไป */
const LONG_BLANK = 90;

/** ตัดหลังคำเชื่อมนอกวงเล็บ: ตัวแรกที่ทำให้ช่องไม่ยาวเกินไป */
function cutCue(seg: string, cues: readonly string[]): [string, string] | undefined {
  let depth = 0;
  let long: [string, string] | undefined;
  for (let i = 0; i < seg.length; i++) {
    const ch = seg[i]!;
    if ('([“'.includes(ch)) depth++;
    else if (')]”'.includes(ch)) depth = Math.max(0, depth - 1);
    if (depth > 0 || i < 4) continue;
    const cue = cues.find((c) => seg.startsWith(c, i) && !seg.startsWith('แต่ละ', i));
    const right = cue && seg.slice(i + cue.length).trim();
    if (!cue || !right || right.length < 3) continue;
    const pair: [string, string] = [seg.slice(0, i + cue.length), right];
    if (right.length <= LONG_BLANK) return pair;
    long ??= pair;
  }
  return long;
}

const NEGATIVE = /^(ห้าม|ไม่ให้|งด|เลี่ยง|หลีกเลี่ยง|อย่า)\s*(.{2,})$/s;
/** ปริมาณ เช่น "≥ 25", "150–300 mg", "10 วัน" (ไม่จับเลขที่ติดตัวอักษร เช่น T4, B19) */
const QUANTITY =
  /(?<![A-Za-z\d.,–-])(?:[<>≤≥~±]\s?)?\d[\d,.]*(?:\s?[–-]\s?\d[\d,.]*)?(?:\s?(?:%|°C|×\s?10[⁰¹²³⁴⁵⁶⁷⁸⁹]+(?:\/[µA-Za-z]+)?|[µm]?g(?:\/[A-Za-z]+)*|mL(?:\/[A-Za-z]+)*|mmHg|mm²?|cm(?:H₂O|²)?|IU(?:\/[A-Za-z]+)*|U\/kg|mEq(?:\/[A-Za-z]+)*|วินาที|นาที|ชั่วโมง|ชม\.|วัน|สัปดาห์|เดือน|ปี|ครั้ง))?/g;

function clozeSegment(seg: string, cues: readonly string[] = CUES, wholeIfPlain = true): RecallPart[] {
  const neg = NEGATIVE.exec(seg);
  const s = cut(seg, STRUCTURE);
  if (s) {
    const [left, sep, right] = s;
    // "EKG: RAD + RVH = TOF" → หัวข้อและเงื่อนไขเป็นคำใบ้ทั้งคู่
    const inner = sep === ':' ? cut(right, [ARROW, ' = ']) : undefined;
    if (inner) return [`${left}: ${inner[0]} ${inner[1]} `, blank(inner[2])];
    return [`${left}${sep === ':' ? ':' : ` ${sep}`} `, blank(right)];
  }
  if (neg) return [`${neg[1]} `, blank(neg[2]!)];
  const cue = cutCue(seg, cues);
  if (cue) return [`${cue[0]} `, blank(cue[1])];
  return wholeIfPlain ? [blank(seg)] : [seg];
}

/** ตัวเลขคือคำตอบ: เว้นเฉพาะตัวเลข ให้ข้อความรอบ ๆ เป็นตัวช่วยจำ */
function clozeQuantities(seg: string): RecallPart[] | undefined {
  const out: RecallPart[] = [];
  let at = 0;
  for (const m of seg.matchAll(QUANTITY)) {
    if (m.index > at) out.push(seg.slice(at, m.index));
    const prev = out.at(-2);
    // "24 ชม.–4 วัน" เป็นช่วงเดียว
    if (prev && isBlank(prev) && /^\s?[–-]\s?$/.test(String(out.at(-1)))) out.splice(-2, 2, blank(prev.blank + String(out.at(-1)) + m[0]));
    else out.push(blank(m[0]));
    at = m.index + m[0].length;
  }
  if (at < seg.length) out.push(seg.slice(at));
  const blanks = out.filter(isBlank).length;
  return blanks > 0 && blanks <= 3 ? out : undefined;
}

/** คำถามที่คำตอบคือตัวเลข — ถ้าถามว่า "ทำอะไร" แต่เว้นแค่ขนาดยา ตัวยาจะโผล่มาเฉลยเอง */
const ASKS_NUMBER = /เท่าไร|เท่าไหร่|กี่|ขนาด|เกณฑ์|เป้า|ระดับ|นาน|เมื่อไ|อายุ|เวลา|ช่วง|สัดส่วน|อัตรา|criteria|severity|severe|dose|cut|target|onset|interval|ratio|%/i;

const text = (parts: RecallPart[]) => parts.map((p) => (isBlank(p) ? p.blank : p)).join('');

/** ประเด็นย่อยในข้อความเดียว */
const points = (source: string) =>
  splitTop(source.replace(/\n+/g, ' · '), ' · ')
    .flatMap((s) => splitTop(s, '; '))
    // "A …ส่วน B …" (ไม่ใช่ "ส่วนใหญ่")
    .flatMap((s) => splitTop(s.replace(/ ส่วน(?=[\sA-Za-z])/g, '\n'), '\n'));

/** ข้อความหลายประเด็น → บรรทัดละประเด็น, เกิน MAX_BLANKS ให้เก็บบรรทัดที่มีตัวใบ้ (ถ้า → แล้ว, ห้าม) ไว้ก่อน */
function clozeLines(source: string, label?: string, cues?: readonly string[]): { lines: RecallLine[]; rest: string[] } {
  const all = points(source).map((s) => clozeSegment(s, cues));
  const keep = new Set(
    all
      .map((parts, i) => ({ i, cued: parts.length > 1 ? 0 : 1 }))
      .sort((a, b) => (a.i === 0 ? -1 : b.i === 0 ? 1 : a.cued - b.cued || a.i - b.i))
      .slice(0, MAX_BLANKS)
      .map((x) => x.i),
  );
  return {
    lines: all.filter((_, i) => keep.has(i)).map((parts, i) => (i === 0 && label ? { label, parts } : { parts })),
    rest: all.filter((_, i) => !keep.has(i)).map(text),
  };
}

const more = (rest: string[], ...notes: (string | undefined)[]) => {
  const out = [rest.length > 0 ? `เพิ่มเติม: ${rest.join(' · ')}` : undefined, ...notes].filter(Boolean);
  return out.length > 0 ? out.join('\n\n') : undefined;
};

/** "A → B · C → D" = สองข้อ แยกบรรทัด; ถ้ามีส่วนที่ไม่ใช่ ถ้า → แล้ว ให้คงไว้ด้วยกัน */
function splitArrows(g: string): string[] {
  const segs = splitTop(g, ' · ');
  return segs.every((s) => cut(s, [ARROW, ' = '])) ? segs : [g.trim()];
}

function ifLine(parts: RecallPart[]): RecallLine {
  const [first, ...rest] = parts;
  if (typeof first !== 'string' || !first.trimEnd().endsWith('→')) return { parts };
  return { label: 'ถ้า', parts: [first.replace(/^ถ้า\s*/, ''), ...rest] };
}

/** กฎหลัก: ใช้ตัวอย่าง "X → Y" ของกฎ, เฉลยมีตัวกฎไว้อธิบาย */
export function recallRule(rule: string, generates: readonly string[]): Recall {
  const lines: RecallLine[] = [];
  const plain: string[] = [];
  for (const g of generates.flatMap(splitArrows)) {
    const parts = clozeSegment(g, CUES, false);
    if (parts.length > 1 && lines.length < MAX_BLANKS) lines.push(ifLine(parts));
    else plain.push(g);
  }
  if (lines.length > 0) return { lines, note: more(plain, `หลัก: ${rule}`) };
  const c = clozeLines(rule, undefined, SOFT_CUES);
  const examples = plain.join(' · ');
  if (c.lines.every((l) => l.parts.every(isBlank))) return { lines: [{ label: 'ตัวอย่าง', parts: [examples] }, { label: 'หลักคือ' , parts: c.lines[0]!.parts }, ...c.lines.slice(1)], note: more(c.rest) };
  return { lines: c.lines, note: more(c.rest, `ตัวอย่าง: ${examples}`) };
}

export function recallErratum(body: string, rule: string): Recall {
  const c = clozeLines(body, 'ข้อยกเว้น', SOFT_CUES);
  // เว้นหมดทุกบรรทัด = ไม่มีอะไรให้นึกต่อ → ให้กฎปกติเป็นคำใบ้
  if (c.lines.every((l) => l.parts.every(isBlank))) return { lines: [{ label: 'ปกติ', parts: [rule] }, ...c.lines], note: more(c.rest) };
  return { lines: c.lines, note: more(c.rest, `กฎปกติ: ${rule}`) };
}

/** ไม่ให้ชื่อโรคหลุดอยู่ในคำใบ้ */
export function hideName(clue: string, name: string): string {
  const main = name.replace(/\s*\([^)]*\)/g, '').trim();
  const short = [...name.matchAll(/\(([^)]*)\)/g)].flatMap((m) => m[1]!.split(/[,/]/)).map((s) => s.trim());
  return [main, ...short.filter((s) => /^[A-Z][A-Za-z0-9-]{1,9}$/.test(s))]
    .filter((s) => s.length >= 2)
    .reduce((acc, s) => acc.replace(new RegExp(`(?<![A-Za-z0-9])${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9])`, 'gi'), '…'), clue);
}

export function recallSignature(c: { name: string; who: string; signature: string }): Recall {
  return {
    lines: [
      { label: 'ถ้าเจอ', parts: [hideName(c.signature, c.name)] },
      { label: 'ใน', parts: [hideName(c.who, c.name)] },
      { label: 'คิดถึง', parts: [blank(c.name)] },
    ],
  };
}

function about(label: string, name: string, body: string, then: string, cues?: readonly string[]): Recall {
  const c = clozeLines(body, then, cues);
  return { lines: [{ label, parts: [name] }, ...c.lines], note: more(c.rest) };
}

export const recallCounter = (name: string, counter: string): Recall => about('ถ้าเป็น', name, counter, 'ทำ');
export const recallDanger = (name: string, danger: string): Recall => about('ถ้าเป็น', name, danger, 'ระวัง');
export function recallVersus(a: string, b: string, feature: string): Recall {
  const words = new Set(`${a} ${b}`.toLowerCase().split(/[\s()/,]+/).filter((w) => w.length >= 2));
  const r = about('แยก', `${a} กับ ${b}`, feature, 'ดูที่', SOFT_CUES);
  // "SVT เร็ว" → SVT [เร็ว]: บอกว่ากำลังถามถึงโรคไหน
  const named = (l: RecallLine): RecallLine => {
    const [only] = l.parts;
    if (l.parts.length !== 1 || !only || !isBlank(only)) return l;
    const m = /^(\S+)\s+(.{3,})$/s.exec(only.blank);
    return m && words.has(m[1]!.toLowerCase()) ? { ...l, parts: [`${m[1]} `, blank(m[2]!)] } : l;
  };
  return { ...r, lines: r.lines.map(named) };
}

/** "โรค → สิ่งที่ทำ" ถามแยกสองช่อง */
function thenDo(think: string): RecallPart[] {
  const s = cut(think, [ARROW]);
  return s ? [blank(s[0]), ' → ', blank(s[2])] : [blank(think)];
}

export function recallExploit(x: { ifSee: string; think: string; exception?: string }): Recall {
  return {
    lines: [
      { label: 'ถ้าเจอ', parts: [x.ifSee.replace(/^(ถ้าเจอ|ถ้าเห็น)\s*/, '')] },
      { label: 'คิดถึง', parts: thenDo(x.think) },
    ],
    note: x.exception && `ยกเว้น: ${x.exception}`,
  };
}

export function recallDistractor(pattern: string, kill: string): Recall {
  return {
    lines: [
      { label: 'ตัวเลือกหลอก', parts: [pattern] },
      { label: 'ผิดเพราะ', parts: [blank(kill)] },
    ],
  };
}

/** ค่าจำ: คำถามเป็นตัวนำ, ถ้าคำตอบเป็นตัวเลขเว้นเฉพาะตัวเลข */
export function recallFact(prompt: string, fact: string): Recall {
  const segs = splitTop(fact.replace(/\n+/g, ' · '), ' · ');
  const kept = segs.slice(0, MAX_BLANKS);
  const numeric = ASKS_NUMBER.test(prompt);
  const lines = kept.map((seg): RecallLine => {
    const s = cut(seg, [': ', ' = ', ARROW]);
    // หลายประเด็น: ฝั่งซ้ายเป็นเงื่อนไข ("13–40 kg: 5 mg") · ประเด็นเดียว: ฝั่งซ้ายอาจเป็นคำตอบเอง จึงไม่โชว์
    if (s && (segs.length > 1 || !/\d/.test(s[0])) && !(segs.length > 1 && s[1] === '→' && /\d/.test(s[0]))) {
      return { parts: [`${s[0]}${s[1] === ':' ? ':' : ` ${s[1]}`} `, blank(s[2])] };
    }
    const q = numeric ? clozeQuantities(seg) : undefined;
    const shown = q?.filter((p) => !isBlank(p)).join('').trim() ?? '';
    return { parts: q && shown.length >= 4 && !isBlank(q[0]!) ? q : [blank(seg)] };
  });
  return { lines: [{ parts: [prompt] }, ...lines], note: more(segs.slice(MAX_BLANKS)) };
}

/** ข้อความล้วนสำหรับสถิติ/ไฟล์ export: ช่องว่างเป็น ____ */
export function recallFront(r: Recall): string {
  return r.lines.map((l) => [l.label, l.parts.map((p) => (isBlank(p) ? '____' : p)).join('')].filter(Boolean).join(' ')).join('\n');
}

export function recallBack(r: Recall): string {
  const answers = r.lines.flatMap((l) => l.parts.filter(isBlank).map((p) => p.blank)).join('\n');
  return r.note ? `${answers}\n\n${r.note}` : answers;
}

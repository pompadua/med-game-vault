import { contentHash } from '../hash';
import { GAME_MODES, type Pack, type GameMode } from '../schema/pack';
import { recallBack, recallCounter, recallDanger, recallDistractor, recallErratum, recallExploit, recallFact, recallFront, recallRule, recallSignature, recallVersus, type Recall } from './recall';
import { LONG_ITEM_TYPES, MEMORY_ITEM_TYPES, type ItemType, type ReviewItem } from './types';

const MEMORY = new Set<ItemType>(MEMORY_ITEM_TYPES);

/** ตัวคั่น elementId ของ tell: `${cardId}~${vsCardId}` */
export const TELL_SEP = '~';
/** ตัวคั่น elementId ของแถว matchup: `${gridId}.${rowId}` */
export const MATCHUP_SEP = '.';

export function itemId(packId: string, type: ItemType, elementId: string): string {
  return `${packId}:${type}:${elementId}`;
}

export function parseItemId(id: string): { packId: string; type: ItemType; elementId: string } {
  const [packId, type, ...rest] = id.split(':');
  return { packId: packId ?? '', type: type as ItemType, elementId: rest.join(':') };
}

export const GAME_ITEM_TYPE: Record<GameMode, ItemType> = {
  deduction: 'deduction',
  guessWho: 'guessWho',
  engine: 'engine',
  legality: 'legality',
  campaign: 'campaign',
  matchups: 'matchup',
  speedrun: 'speedrun',
  mcq: 'mcq',
  meq: 'meq',
};

function omitRetired<T extends { retired?: boolean }>(el: T): Omit<T, 'retired'> {
  const { retired: _r, ...rest } = el;
  return rest;
}

/** แผนภาพเป็นตัวช่วยอธิบาย ไม่ใช่เนื้อหาที่ต้องจำ — ไม่รวมใน contentHash */
function omitDiagram<T extends { diagram?: unknown }>(el: T): Omit<T, 'diagram'> {
  const { diagram: _d, ...rest } = el;
  return rest;
}

/**
 * แตก pack เป็น review items แบบ deterministic: input เดิม → output เดิมเสมอ
 * และผลลัพธ์เรียงตาม id (ไม่ขึ้นกับลำดับใน array ของ JSON)
 */
export function extractItems(pack: Pack): ReviewItem[] {
  const packId = pack.meta.id;
  const out: ReviewItem[] = [];
  const cardName = new Map(pack.cards.map((c) => [c.id, c.name]));
  const ruleText = new Map(pack.rulebook.coreRules.map((r) => [r.id, r.rule]));

  const push = (
    type: ItemType,
    elementId: string,
    siblingKey: string,
    hashed: unknown,
    retired: boolean | undefined,
    extra: Partial<ReviewItem> = {},
  ) => {
    out.push({
      id: itemId(packId, type, elementId),
      packId,
      type,
      elementId,
      kind: MEMORY.has(type) ? 'memory' : 'puzzle',
      siblingKey: `${packId}:${siblingKey}`,
      contentHash: contentHash(hashed),
      retired: retired === true,
      long: LONG_ITEM_TYPES.includes(type),
      ...extra,
    });
  };

  /** item ความจำ: การ์ดแบบ ถ้า → แล้ว / เว้นคำตอบ (front/back เป็นข้อความล้วนของการ์ดเดียวกัน) */
  const memory = (context: string, recall: Recall): Partial<ReviewItem> => ({ context, recall, front: recallFront(recall), back: recallBack(recall) });

  for (const r of pack.rulebook.coreRules) {
    push('rule', r.id, `rule:${r.id}`, omitRetired(r), r.retired, memory('กฎหลัก', recallRule(r.rule, r.generates)));
  }

  for (const e of pack.rulebook.errata) {
    const rule = ruleText.get(e.breaksRule) ?? e.breaksRule;
    push('erratum', e.id, `rule:${e.breaksRule}`, { ...omitRetired(e), rule }, e.retired, memory('ข้อยกเว้น', recallErratum(e.text, rule)));
  }

  for (const c of pack.cards) {
    const sib = `card:${c.id}`;
    const base = { name: c.name, who: c.who };
    push('signature', c.id, sib, { ...base, signature: c.signature }, c.retired, memory(c.name, recallSignature(c)));
    push('counter', c.id, sib, { ...base, counter: c.counter }, c.retired, memory(c.name, recallCounter(c.name, c.counter)));
    push('danger', c.id, sib, { ...base, danger: c.danger }, c.retired, memory(c.name, recallDanger(c.name, c.danger)));
    for (const t of c.tells) {
      const vsName = cardName.get(t.vs) ?? t.vs;
      push(
        'tell',
        `${c.id}${TELL_SEP}${t.vs}`,
        sib,
        { card: c.name, vs: vsName, feature: t.feature },
        c.retired || t.retired,
        memory(`${c.name} vs ${vsName}`, recallVersus(c.name, vsName, t.feature)),
      );
    }
    for (const m of c.memorize) {
      push('memorize', m.id, sib, { card: c.name, ...omitRetired(m) }, c.retired || m.retired, memory(`${c.name} · ค่าจำ`, recallFact(m.prompt, m.fact)));
    }
  }

  for (const x of pack.exploits) {
    push('exploit', x.id, `exploit:${x.id}`, omitRetired(x), x.retired, memory(x.strength === 'rule' ? 'ถ้าเจอ → คิดถึง' : 'ถ้าเจอ → คิดถึง (โดยทั่วไป)', recallExploit(x)));
  }

  for (const d of pack.distractorPatterns) {
    push('distractor', d.id, `distractor:${d.id}`, omitRetired(d), d.retired, memory('ตัวหลอก', recallDistractor(d.pattern, d.kill)));
  }

  for (const p of pack.trapPairs) {
    const a = cardName.get(p.a) ?? p.a;
    const b = cardName.get(p.b) ?? p.b;
    push('trapPair', p.id, `trap:${p.id}`, { a, b, decider: p.decider }, p.retired, memory(`${a} vs ${b}`, recallVersus(a, b, p.decider)));
  }

  for (const mode of GAME_MODES) {
    const list = pack.games[mode];
    if (!list) continue;
    const type = GAME_ITEM_TYPE[mode];
    for (const g of list) {
      if (mode === 'matchups') {
        const grid = g as NonNullable<Pack['games']['matchups']>[number];
        for (const row of grid.rows) {
          const conditions = grid.conditions.map((c) => c.label);
          push(type, `${grid.id}${MATCHUP_SEP}${row.id}`, `game:${grid.id}`, { conditions, ...omitRetired(row) }, grid.retired || row.retired, {
            context: `${grid.title} · ${row.drug}`,
            targetSeconds: grid.targetSeconds,
          });
        }
        continue;
      }
      push(type, g.id, `game:${g.id}`, omitDiagram(omitRetired(g)), g.retired, {
        context: 'title' in g ? g.title : undefined,
        targetSeconds: g.targetSeconds,
      });
    }
  }

  return out.sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
}

export function countByType(items: ReviewItem[]): Partial<Record<ItemType, number>> {
  const counts: Partial<Record<ItemType, number>> = {};
  for (const it of items) {
    if (it.retired) continue;
    counts[it.type] = (counts[it.type] ?? 0) + 1;
  }
  return counts;
}

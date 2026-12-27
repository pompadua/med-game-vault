import { useMemo, useState } from 'react';
import { isBlank, type Recall } from '../../core/items/recall';
import type { ReviewItem } from '../../core/items/types';

export interface RecallState {
  recall: Recall;
  total: number;
  opened: ReadonlySet<number>;
  /** เปิดครบทุกช่อง = ให้คะแนนได้ */
  done: boolean;
  open: (i: number) => void;
  next: () => void;
  all: () => void;
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

export function useRecall(item: ReviewItem): RecallState {
  const recall = useMemo<Recall>(() => item.recall ?? { lines: [{ parts: [item.front ?? ''] }, { parts: [{ blank: item.back ?? '' }] }] }, [item]);
  const total = useMemo(() => recall.lines.reduce((n, l) => n + l.parts.filter(isBlank).length, 0), [recall]);
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set());
  const open = (i: number) => setOpened((s) => new Set(s).add(i));
  return {
    recall,
    total,
    opened,
    done: opened.size >= total,
    open,
    next: () => setOpened((s) => {
      const i = range(total).find((k) => !s.has(k));
      return i === undefined ? s : new Set(s).add(i);
    }),
    all: () => setOpened(new Set(range(total))),
  };
}

/** ชื่อเรื่องเหนือการ์ด: ใบความจำบอกในตัวการ์ดแล้ว (และ "อาการ → โรค" จะเฉลยชื่อโรค) เหลือแค่ค่าจำที่ต้องรู้ว่าเป็นของโรคไหน */
export const contextOf = (item: ReviewItem) => (item.kind === 'puzzle' || item.type === 'memorize' ? item.context : undefined);

export function RecallText({ state }: { state: RecallState }) {
  let n = -1;
  return (
    <>
      <div className="recall">
        {state.recall.lines.map((line, i) => (
          <div key={i} className="recall-line">
            {line.label && <span className="recall-label">{line.label}</span>}
            <p>
              {line.parts.map((p, k) => {
                if (!isBlank(p)) return <span key={k}>{p}</span>;
                n += 1;
                const id = n;
                return state.opened.has(id) ? (
                  <strong key={k} className="recall-answer">
                    {p.blank}
                  </strong>
                ) : (
                  <button
                    key={k}
                    type="button"
                    className="recall-blank"
                    aria-label={`เปิดช่องที่ ${id + 1}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      state.open(id);
                    }}
                  >
                    ?
                  </button>
                );
              })}
            </p>
          </div>
        ))}
      </div>
      {state.done && state.recall.note && <p className="recall-note">{state.recall.note}</p>}
    </>
  );
}

/** ปุ่มก่อนเปิดครบ */
export function RevealButtons({ state }: { state: RecallState }) {
  const left = state.total - state.opened.size;
  if (left <= 1) {
    return (
      <button type="button" className="primary big" onClick={state.next}>
        เปิดคำตอบ
      </button>
    );
  }
  return (
    <div className="reveal-buttons">
      <button type="button" className="reveal-all" onClick={state.all}>
        เปิดหมด
      </button>
      <button type="button" className="primary big" onClick={state.next}>
        เปิดช่องถัดไป ({left})
      </button>
    </div>
  );
}

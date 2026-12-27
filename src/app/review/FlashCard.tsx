import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { ReviewItem } from '../../core/items/types';
import type { GradeResult } from './MemoryCard';
import { RecallText, RevealButtons, useRecall } from './RecallCard';

/** ปัดเกินกี่ px ถึงนับว่าเลือก */
const SWIPE = 90;

/**
 * Flashcard: อ่านประโยค นึกคำในช่องว่าง → แตะเปิดทีละช่อง → ปัดขวา/ซ้าย (หรือกดปุ่ม)
 * จำได้ = Good, จำไม่ได้ = Again + ชนิดผิด "ไม่รู้ข้อเท็จจริง" (ไม่ถามซ้ำทุกใบ ให้ไหลต่อเนื่อง)
 */
export function FlashCard({ item, onGraded }: { item: ReviewItem; onGraded: (r: GradeResult) => void }) {
  const recall = useRecall(item);
  const { done } = recall;
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number } | undefined>(undefined);
  const shownAt = useRef(performance.now());
  const answered = useRef(false);

  const answer = (known: boolean) => {
    // กันกดซ้ำระหว่างรอการ์ดใบถัดไป
    if (answered.current) return;
    answered.current = true;
    const durationMs = performance.now() - shownAt.current;
    onGraded(known ? { grade: 3, durationMs } : { grade: 1, durationMs, errorType: 'fact' });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        // ปุ่มที่โฟกัสอยู่จัดการเอง
        if ((e.target as HTMLElement)?.closest('button, a')) return;
        e.preventDefault();
        recall.next();
      } else if (done && e.key === 'ArrowRight') answer(true);
      else if (done && e.key === 'ArrowLeft') answer(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const down = (e: PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY };
  };
  const move = (e: PointerEvent) => {
    if (!start.current || !done) return;
    setDx(e.clientX - start.current.x);
  };
  const up = (e: PointerEvent) => {
    const s = start.current;
    start.current = undefined;
    setDx(0);
    if (!s) return;
    const x = e.clientX - s.x;
    if (done && Math.abs(x) >= SWIPE) answer(x > 0);
    // แตะช่องว่างโดยตรง = เปิดช่องนั้น (ปุ่มจัดการเอง), แตะที่อื่นบนการ์ด = ช่องถัดไป
    else if (Math.abs(x) < 8 && Math.abs(e.clientY - s.y) < 8 && !(e.target as HTMLElement).closest('button')) recall.next();
  };

  const lean = Math.abs(dx) >= SWIPE ? (dx > 0 ? ' know' : ' forget') : '';
  return (
    <>
      <div
        className={`flash${done ? ' opened' : ''}${lean}`}
        style={dx ? { transform: `translateX(${dx}px) rotate(${dx / 40}deg)` } : undefined}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => {
          start.current = undefined;
          setDx(0);
        }}
      >
        <RecallText state={recall} />
      </div>
      <div className="answer-bar">
        {done ? (
          <div className="flash-buttons">
            <button type="button" className="grade g1" onClick={() => answer(false)}>
              <span className="grade-label">← จำไม่ได้</span>
            </button>
            <button type="button" className="grade g3" onClick={() => answer(true)}>
              <span className="grade-label">จำได้ →</span>
            </button>
          </div>
        ) : (
          <RevealButtons state={recall} />
        )}
      </div>
    </>
  );
}

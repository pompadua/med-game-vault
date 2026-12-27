import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { ReviewItem } from '../../core/items/types';
import type { GradeResult } from './MemoryCard';

/** ปัดเกินกี่ px ถึงนับว่าเลือก */
const SWIPE = 90;

/**
 * Flashcard: นึกคำตอบ → แตะพลิก → ปัดขวา/ซ้าย (หรือกดปุ่ม)
 * จำได้ = Good, จำไม่ได้ = Again + ชนิดผิด "ไม่รู้ข้อเท็จจริง" (ไม่ถามซ้ำทุกใบ ให้ไหลต่อเนื่อง)
 */
export function FlipCard({ item, onGraded }: { item: ReviewItem; onGraded: (r: GradeResult) => void }) {
  const [flipped, setFlipped] = useState(false);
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
        setFlipped((f) => !f);
      } else if (flipped && e.key === 'ArrowRight') answer(true);
      else if (flipped && e.key === 'ArrowLeft') answer(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const down = (e: PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY };
  };
  const move = (e: PointerEvent) => {
    if (!start.current || !flipped) return;
    setDx(e.clientX - start.current.x);
  };
  const up = (e: PointerEvent) => {
    const s = start.current;
    start.current = undefined;
    setDx(0);
    if (!s) return;
    const x = e.clientX - s.x;
    if (flipped && Math.abs(x) >= SWIPE) answer(x > 0);
    else if (Math.abs(x) < 8 && Math.abs(e.clientY - s.y) < 8) setFlipped((f) => !f);
  };

  const lean = Math.abs(dx) >= SWIPE ? (dx > 0 ? ' know' : ' forget') : '';
  return (
    <>
      <div
        className={`flip${flipped ? ' flipped' : ''}${lean}`}
        style={dx ? { transform: `translateX(${dx}px) rotate(${dx / 40}deg)` } : undefined}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => {
          start.current = undefined;
          setDx(0);
        }}
      >
        <div className="flip-inner">
          <div className="flip-face" aria-hidden={flipped}>
            <p>{item.front}</p>
            <span className="muted small">แตะเพื่อพลิก</span>
          </div>
          <div className="flip-face flip-back" aria-hidden={!flipped}>
            <p>{item.back}</p>
          </div>
        </div>
      </div>
      <div className="answer-bar">
        {flipped ? (
          <div className="flip-buttons">
            <button type="button" className="grade g1" onClick={() => answer(false)}>
              <span className="grade-label">← จำไม่ได้</span>
            </button>
            <button type="button" className="grade g3" onClick={() => answer(true)}>
              <span className="grade-label">จำได้ →</span>
            </button>
          </div>
        ) : (
          <button type="button" className="primary big" onClick={() => setFlipped(true)}>
            พลิกการ์ด
          </button>
        )}
      </div>
    </>
  );
}

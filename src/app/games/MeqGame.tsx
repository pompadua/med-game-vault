import { useEffect, useMemo, useState } from 'react';
import { scoreMeq } from '../../core/games/score';
import type { Meq } from '../../core/schema/pack';
import { gradeMeq } from '../../core/srs/grading';
import { Analysis, GradeFooter, HintButton, SubmitBar, useStopwatch, type PlayContext } from './common';

/** ร่างคำตอบเก็บในเครื่อง: ปิดแอปกลางเคสแล้วกลับมาเขียนต่อได้ */
interface Draft {
  /** id ของทุกตอน — เนื้อหาเปลี่ยนโครงแล้วไม่ใช้ร่างเก่า */
  parts: string;
  answers: string[];
  draft: string;
  ms: number;
}
const draftKey = (itemId: string) => `mgv-meq:${itemId}`;

function readDraft(itemId: string, parts: string): Draft | undefined {
  try {
    const d = JSON.parse(localStorage.getItem(draftKey(itemId)) ?? 'null') as Draft | null;
    return d && d.parts === parts && Array.isArray(d.answers) ? d : undefined;
  } catch {
    return undefined;
  }
}

function writeDraft(itemId: string, d: Draft | undefined): void {
  try {
    if (d) localStorage.setItem(draftKey(itemId), JSON.stringify(d));
    else localStorage.removeItem(draftKey(itemId));
  } catch {
    // ไม่มี storage ก็เล่นได้ แค่กลับมาเขียนต่อไม่ได้
  }
}

const clock = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

/** MEQ: อ่านสถานการณ์ → พิมพ์ตอบ → ส่งแล้วแก้ไม่ได้ → ตอนถัดไปเฉลยในตัว → จบแล้วให้คะแนนตาม checklist */
export function MeqGame({ game, itemId, ctx }: { game: Meq; itemId: string; ctx: PlayContext }) {
  const partsKey = game.parts.map((p) => p.id).join('|');
  const saved = useMemo(() => readDraft(itemId, partsKey), [itemId, partsKey]);
  const [answers, setAnswers] = useState<string[]>(saved?.answers ?? []);
  const [text, setText] = useState(saved?.draft ?? '');
  const [hint, setHint] = useState(false);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const step = answers.length;
  const writing = step < game.parts.length;
  const { ms, seconds } = useStopwatch(!writing, saved?.ms ?? 0);

  useEffect(() => {
    writeDraft(itemId, submitted ? undefined : { parts: partsKey, answers, draft: text, ms: Math.round(ms) });
    // บันทึกเมื่อคำตอบเปลี่ยน และทุก ~5 วินาทีเพื่อเก็บเวลา
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers, text, submitted, Math.floor(seconds / 5)]);

  // ขึ้นตอนใหม่: เลื่อนไปที่สถานการณ์ใหม่
  useEffect(() => {
    if (step > 0) document.getElementById(writing ? `meq-part-${step}` : 'meq-score')?.scrollIntoView({ block: 'start' });
  }, [step, writing]);

  const submit = () => {
    setAnswers((a) => [...a, text.trim()]);
    setText('');
  };

  const left = game.targetSeconds - seconds;
  const timer = <span className={left < 0 ? 'timer over' : 'timer'}>⏱ {left >= 0 ? `เหลือ ${clock(left)}` : `เกิน ${clock(-left)}`}</span>;

  if (writing) {
    return (
      <div className="meq">
        <div className="meq-top">
          <h2>{game.title}</h2>
          {timer}
        </div>
        {game.parts.slice(0, step + 1).map((p, i) => (
          <section key={p.id} id={`meq-part-${i}`} className={i === step ? 'panel meq-part current' : 'panel meq-part'}>
            <h3>
              ตอนที่ {i + 1}/{game.parts.length}
            </h3>
            <p className="meq-scenario">{p.scenario}</p>
            <p className="meq-question">{p.question}</p>
            {i < step ? (
              <div className="meq-answer">
                <span className="muted small">คำตอบของคุณ (แก้ไม่ได้แล้ว)</span>
                <p>{answers[i] || '— ไม่ได้ตอบ —'}</p>
              </div>
            ) : (
              <textarea
                aria-label={`คำตอบตอนที่ ${i + 1}`}
                rows={7}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="เขียนคำตอบเป็นข้อ ๆ เหมือนในห้องสอบ"
              />
            )}
          </section>
        ))}
        <HintButton hint={game.hint} used={hint} onUse={() => setHint(true)} />
        <SubmitBar label={step + 1 < game.parts.length ? 'ส่งคำตอบ เปิดตอนต่อไป' : 'ส่งคำตอบ แล้วตรวจ'} disabled={!text.trim()} onSubmit={submit} extra={!text.trim() && <button type="button" className="link-button" onClick={submit}>ข้าม</button>} />
      </div>
    );
  }

  const score = scoreMeq(game, ticked);
  const base = gradeMeq({ earned: score.earned, total: score.total, elapsedSeconds: seconds, targetSeconds: game.targetSeconds });
  const grade = hint && base > 2 ? 2 : base;
  return (
    <div className="meq">
      <div className="meq-top" id="meq-score">
        <h2>ตรวจคำตอบ</h2>
        <span className="meq-total num">
          {score.earned}/{score.total}
        </span>
      </div>
      <p className="muted small">
        {submitted ? `ใช้เวลา ${clock(seconds)}` : `ติ๊กข้อที่คุณเขียนไว้จริงในคำตอบ · ใช้เวลา ${clock(seconds)}`}
      </p>
      {game.parts.map((p, i) => (
        <section key={p.id} className="panel meq-part">
          <h3>
            ตอนที่ {i + 1} · {score.parts[i]!.earned}/{score.parts[i]!.total} คะแนน
          </h3>
          <p className="meq-question">{p.question}</p>
          <div className="meq-answer">
            <span className="muted small">คำตอบของคุณ</span>
            <p>{answers[i] || '— ไม่ได้ตอบ —'}</p>
          </div>
          <ul className="meq-keys">
            {p.keyPoints.map((k) => {
              const id = `${p.id}.${k.id}`;
              return (
                <li key={k.id}>
                  <label className="plan-check">
                    <input
                      type="checkbox"
                      disabled={submitted}
                      checked={ticked.has(id)}
                      onChange={(e) =>
                        setTicked((s) => {
                          const next = new Set(s);
                          if (e.target.checked) next.add(id);
                          else next.delete(id);
                          return next;
                        })
                      }
                    />
                    <span>
                      {k.text} <span className="muted small">({k.points})</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {submitted ? (
        <>
          <Analysis title="สรุปเคส" diagram={game.diagram}>
            <p>{game.explanation}</p>
          </Analysis>
          <GradeFooter
            grade={grade}
            durationMs={ms}
            detail={{ earned: score.earned, total: score.total, hintUsed: hint, parts: score.parts, answers, missed: game.parts.flatMap((p) => p.keyPoints.filter((k) => !ticked.has(`${p.id}.${k.id}`)).map((k) => k.text)) }}
            ctx={ctx}
          />
        </>
      ) : (
        <SubmitBar label={`ยืนยันคะแนน ${score.earned}/${score.total}`} onSubmit={() => setSubmitted(true)} />
      )}
    </div>
  );
}

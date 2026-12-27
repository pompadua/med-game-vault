import { useEffect, useMemo, useRef, useState } from 'react';
import { extractItems } from '../../core/items/extract';
import { ITEM_TYPE_LABEL, ITEM_TYPES, MEMORY_ITEM_TYPES, PUZZLE_ITEM_TYPES, type ItemType, type ReviewItem } from '../../core/items/types';
import { migratePack } from '../../core/schema/migrate';
import { Pack } from '../../core/schema/pack';
import { CORE_TYPES } from '../../core/plan';
import { GRADE_LABEL, type GradeValue } from '../../core/srs/model';
import { resumeItems, sessionKey, type PausedSession } from '../../core/srs/paused';
import { pickPracticeItems } from '../../core/srs/practice';
import type { QueueEntry } from '../../core/srs/queue';
import { Badge } from '../components/ui';
import { findEntry, vaultIndex } from '../data/vault';
import { PausedContext } from '../games/common';
import { useItems, useReviewData } from '../hooks';
import { clearPaused, getPaused, recordReview, savePaused } from '../repo';
import { ItemView } from '../review/ItemView';
import { FlashCard } from '../review/FlashCard';
import { contextOf } from '../review/RecallCard';
import type { GradeResult } from '../review/MemoryCard';
import { href } from '../router';

/** DEV เท่านั้น: pack fixture ที่มีครบทุกโหมด ไว้ทดลองเล่น (ไม่ถูก bundle ใน production) */
async function loadDemoPack(): Promise<Pack | undefined> {
  if (!import.meta.env.DEV) return undefined;
  const mods = import.meta.glob<{ default: unknown }>('/tests/fixtures/demo-all-modes.json');
  const load = Object.values(mods)[0];
  return load ? Pack.parse(migratePack((await load()).default)) : undefined;
}

function parseTypes(v: string | null): Set<ItemType> | undefined {
  if (!v || v === 'all') return undefined;
  if (v === 'memory') return new Set(MEMORY_ITEM_TYPES);
  if (v === 'puzzle') return new Set(PUZZLE_ITEM_TYPES);
  const list = v.split(',').filter((t): t is ItemType => (ITEM_TYPES as readonly string[]).includes(t));
  return list.length ? new Set(list) : undefined;
}

/** query สำหรับเปิดชุดเดิมอีกครั้ง (ตัด seed/resume) */
function replayQuery(query: URLSearchParams): string {
  const q = new URLSearchParams(query);
  q.delete('seed');
  q.delete('resume');
  return q.toString();
}

/** ชื่อชุดเล่นสำหรับการ์ด "ค้างไว้" */
export function sessionLabel(query: URLSearchParams): string {
  const packs = query.get('packs')?.split(',') ?? [];
  const where = packs.length === 1 ? (findEntry(packs[0]!)?.title ?? packs[0]!) : packs.length > 1 ? `${packs.length} pack` : query.get('rotation') || query.get('tag') || 'ทุก pack';
  const t = query.get('types');
  const flash = query.get('flash') === '1' && (query.get('core') === '1' ? 'Flashcard ข้อแกน' : 'Flashcard');
  const what = flash ? flash : !t || t === 'all' ? 'ทุกชนิด' : t === 'puzzle' ? 'ทุกเกม' : t === 'memory' ? 'การ์ดความจำ' : t.split(',').map((x) => ITEM_TYPE_LABEL[x as ItemType] ?? x).join(' + ');
  return `${query.get('mode') === 'boss' ? '👑 Boss · ' : ''}${where} · ${what}`;
}

/**
 * เล่นชุดเกม/ฝึก
 * - fsrs=1: นับเข้าตาราง FSRS (ทุกการเล่นที่เริ่มจากหน้า pack, boss ที่ติ๊กนับ)
 * - ไม่มี fsrs: ฝึกนอกตาราง บันทึก log แต่ไม่กระทบตาราง
 * - ทุกข้อที่ตอบบันทึกทันที; ชุดที่ยังไม่จบเก็บไว้เล่นต่อได้ (resume=1)
 */
export function PlayPage({ query }: { query: URLSearchParams }) {
  const mode = query.get('mode') === 'boss' ? 'boss' : 'practice';
  const single = query.get('item');
  const demo = query.get('demo') === '1';
  const countsToFsrs = !demo && query.get('fsrs') === '1';
  const n = Math.max(1, Math.min(200, Number(query.get('n')) || 10));
  const minutes = Number(query.get('minutes')) || 0;
  const packParam = query.get('packs');
  const tag = query.get('tag');
  const rotation = query.get('rotation');
  const weak = query.get('weak') === '1';
  const flash = query.get('flash') === '1';
  const core = query.get('core') === '1';
  const unseen = query.get('unseen') === '1';
  const types = useMemo(() => (core ? new Set<ItemType>(CORE_TYPES) : flash ? new Set<ItemType>(MEMORY_ITEM_TYPES) : parseTypes(query.get('types'))), [core, flash, query]);
  const wantResume = query.get('resume') === '1';
  const key = sessionKey(query);
  // เก็บชุดค้างไว้ได้เมื่อเป็นชุดหลายข้อจริง (ไม่ใช่ข้อเดียว/โหมด demo)
  const canPause = !single && !demo;

  const packIds = useMemo(() => {
    let list = vaultIndex.packs;
    if (packParam) list = list.filter((p) => packParam.split(',').includes(p.id));
    if (tag) list = list.filter((p) => p.tags.includes(tag));
    if (rotation) list = list.filter((p) => p.rotation === rotation);
    if (single) list = vaultIndex.packs.filter((p) => p.id === single.split(':')[0]);
    return list.map((p) => p.id);
  }, [packParam, tag, rotation, single]);

  const fromPack = single?.split(':')[0] ?? (packParam && !packParam.includes(',') && countsToFsrs ? packParam : undefined);
  const backHref = query.get('from') === 'home' ? href('/') : fromPack ? href(`/pack/${fromPack}`, { tab: 'games' }) : href('/practice');

  const data = useReviewData();
  const vaultItems = useItems(demo ? [] : packIds);
  const [demoPack, setDemoPack] = useState<Pack>();
  useEffect(() => {
    if (demo) void loadDemoPack().then(setDemoPack);
  }, [demo]);

  const source = useMemo(() => {
    if (demo) return demoPack ? { items: extractItems(demoPack), packs: new Map([[demoPack.meta.id, demoPack]]) } : undefined;
    return vaultItems;
  }, [demo, demoPack, vaultItems]);

  const seed = useRef(Number(query.get('seed')) || Date.now());
  const [session, setSession] = useState<ReviewItem[]>();
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<{ item: ReviewItem; grade: GradeValue }[]>([]);
  const [resumed, setResumed] = useState(false);

  // เวลาที่เล่นไปแล้ว (ไม่นับช่วง pause): base = สะสม, runStart = เริ่มช่วงที่กำลังเดิน
  const baseMs = useRef(0);
  const runStart = useRef<number | undefined>(Date.now());
  const [paused, setPaused] = useState(false);
  const [now, setNow] = useState(Date.now());
  const elapsedMs = () => baseMs.current + (runStart.current === undefined ? 0 : Date.now() - runStart.current);

  useEffect(() => {
    if (session || !source || !data) return;
    let alive = true;
    void (async () => {
      const saved = wantResume && canPause ? await getPaused(key) : undefined;
      if (!alive) return;
      if (saved) {
        const done = resumeItems(saved.itemIds.slice(0, saved.index), source.items);
        const rest = resumeItems(saved.itemIds.slice(saved.index), source.items);
        const byId = new Map(source.items.map((i) => [i.id, i]));
        setResults(saved.results.flatMap((r) => (byId.has(r.itemId) ? [{ item: byId.get(r.itemId)!, grade: r.grade as GradeValue }] : [])));
        setIndex(done.length);
        baseMs.current = saved.elapsedMs;
        runStart.current = Date.now();
        setResumed(true);
        setSession([...done, ...rest]);
      } else if (single) {
        const it = source.items.find((i) => i.id === single);
        setSession(it ? [it] : []);
      } else if (demo) {
        setSession(source.items.filter((i) => !types || types.has(i.type)));
      } else {
        setSession(
          pickPracticeItems(source.items, data.states, data.logs, {
            packIds: new Set(packIds),
            types,
            weakBelow: weak ? data.settings.weakThreshold : undefined,
            unseenOnly: unseen,
            count: n,
            seed: seed.current,
          }),
        );
      }
    })();
    return () => {
      alive = false;
    };
  }, [session, source, data, single, demo, types, packIds, weak, unseen, n, wantResume, canPause, key]);

  const timeLimit = mode === 'boss' && session ? (minutes > 0 ? minutes * 60 : session.reduce((s, i) => s + (i.targetSeconds ?? 20), 0)) : undefined;
  useEffect(() => {
    if (!timeLimit || paused) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [timeLimit, paused]);
  void now;
  const elapsed = elapsedMs() / 1000;
  const timeUp = timeLimit !== undefined && elapsed >= timeLimit;
  const finished = !!session && (timeUp || index >= session.length);

  const snapshot = (nextIndex: number, nextResults: { item: ReviewItem; grade: GradeValue }[], nextSession: ReviewItem[]): PausedSession => ({
    key,
    query: replayQuery(query),
    label: sessionLabel(query),
    itemIds: nextSession.map((i) => i.id),
    index: nextIndex,
    results: nextResults.map((r) => ({ itemId: r.item.id, grade: r.grade })),
    elapsedMs: Math.round(elapsedMs()),
    savedAt: new Date().toISOString(),
  });

  // จบชุด (ตอบครบหรือหมดเวลา) → ไม่ต้องเก็บไว้เล่นต่อแล้ว
  useEffect(() => {
    if (finished && canPause) void clearPaused(key);
  }, [finished, canPause, key]);

  if (!session || !data || !source) return <div className="page">กำลังเตรียม…</div>;

  const current = !finished ? session[index] : undefined;

  const pause = () => {
    if (runStart.current !== undefined) baseMs.current += Date.now() - runStart.current;
    runStart.current = undefined;
    setPaused(true);
  };
  const unpause = () => {
    runStart.current = Date.now();
    setPaused(false);
  };
  const saveAndExit = async () => {
    if (canPause && results.length > 0 && index < session.length) await savePaused(snapshot(index, results, session));
    window.location.hash = backHref;
  };
  const discardAndExit = async () => {
    if (canPause) await clearPaused(key);
    window.location.hash = backHref;
  };

  const onGraded = async (r: GradeResult) => {
    if (!current) return;
    if (!demo) {
      await recordReview({
        item: current,
        grade: r.grade,
        now: new Date(),
        durationMs: r.durationMs,
        errorType: r.errorType,
        note: r.note,
        detail: r.detail,
        session: mode,
        countsToFsrs,
      });
    }
    const nextResults = [...results, { item: current, grade: r.grade }];
    // flashcard ที่จำไม่ได้: วนกลับท้ายกองหนึ่งครั้ง
    const again = flash && r.grade === 1 && !results.some((x) => x.item.id === current.id);
    const nextSession = again ? [...session, current] : session;
    // บันทึกจุดที่เล่นถึงทุกข้อ: ปิดแอป/แท็บกลางคันก็กลับมาเล่นต่อได้
    if (canPause && index + 1 < nextSession.length) await savePaused(snapshot(index + 1, nextResults, nextSession));
    if (again) setSession(nextSession);
    setResults(nextResults);
    setIndex((i) => i + 1);
  };

  if (!current) {
    // การ์ดที่วนซ้ำนับครั้งสุดท้ายครั้งเดียว
    const last = [...new Map(results.map((r) => [r.item.id, r.grade])).values()];
    const counts = ([1, 2, 3, 4] as GradeValue[]).map((g) => [g, last.filter((x) => x === g).length] as const);
    const correct = last.filter((x) => x > 1).length;
    return (
      <div className="page done">
        <h1>{mode === 'boss' ? 'จบ Boss round' : 'จบชุดนี้'}</h1>
        {session.length === 0 && <p className="hint">ไม่มี item ที่ตรงเงื่อนไข</p>}
        {timeUp && <p className="hint">หมดเวลา</p>}
        <p className="hero-number">
          {correct}/{last.length}
        </p>
        <p className="muted">
          {counts.map(([g, c]) => `${GRADE_LABEL[g]} ${c}`).join(' · ')} · {Math.round(elapsed / 60)} นาที
        </p>
        <p className="muted small">
          {demo ? 'โหมด demo: ไม่บันทึกอะไร' : countsToFsrs ? 'นับเข้าตาราง FSRS แล้ว' : 'ไม่กระทบตาราง FSRS (บันทึก log ไว้ดูสถิติ/จุดอ่อน)'}
        </p>
        <div className="button-row center">
          <a className="button-link" href={backHref}>
            {query.get('from') === 'home' ? 'กลับไปแผนวันนี้' : fromPack ? 'กลับไปหน้า pack' : 'ฝึกชุดใหม่'}
          </a>
          {backHref !== href('/') && (
            <a className="button-link" href={href('/')}>
              หน้าหลัก
            </a>
          )}
        </div>
      </div>
    );
  }

  const entry: QueueEntry = { item: current, state: data.states.get(current.id), r: undefined, isNew: !data.states.has(current.id), estSeconds: current.targetSeconds ?? 20 };
  return (
    <div className="page review">
      <header className="review-head">
        <button type="button" className="icon-button back" aria-label={canPause ? 'บันทึกแล้วออก' : 'ออก'} onClick={() => void saveAndExit()}>
          ✕
        </button>
        <span className="muted small">
          {mode === 'boss' ? '👑 Boss' : demo ? 'Demo' : 'เล่น'} · {index + 1}/{session.length}
          {timeLimit !== undefined && ` · เหลือ ${Math.max(0, Math.ceil(timeLimit - elapsed))} วิ`}
        </span>
        {canPause ? (
          <button type="button" className="icon-button pause-button" aria-label="พัก" onClick={pause}>
            ⏸
          </button>
        ) : (
          <span />
        )}
      </header>
      <div className="session-progress" aria-hidden="true">
        <span style={{ width: `${(100 * index) / Math.max(1, session.length)}%` }} />
      </div>
      <div className="badges">
        <Badge tone="accent">{ITEM_TYPE_LABEL[current.type]}</Badge>
        {countsToFsrs ? <Badge tone="accent">นับเข้า FSRS</Badge> : <Badge tone="muted">ไม่นับเข้า FSRS</Badge>}
        {resumed && <Badge tone="muted">เล่นต่อจากที่ค้างไว้</Badge>}
      </div>
      <div className={paused ? 'paused-hide' : undefined}>
        {current.kind === 'memory' && contextOf(current) && <p className="muted small context">{contextOf(current)}</p>}
        <PausedContext.Provider value={paused}>
          {flash ? <FlashCard key={`${current.id}#${index}`} item={current} onGraded={onGraded} /> : <ItemView key={`${current.id}#${index}`} entry={entry} settings={data.settings} pack={source.packs.get(current.packId)} showIntervals={countsToFsrs} practice={!countsToFsrs} onGraded={onGraded} />}
        </PausedContext.Provider>
      </div>
      {paused && (
        <div className="scrim">
          <div className="pause-sheet" role="dialog" aria-modal="true" aria-labelledby="pause-title">
            <h2 id="pause-title">พักไว้</h2>
            <p className="muted small">
              ตอบไปแล้ว {results.length}/{session.length} ข้อ · ข้อที่ตอบแล้วถูกบันทึกเรียบร้อย{mode === 'boss' ? ' · เวลาหยุดเดินระหว่างพัก' : ''}
            </p>
            <button type="button" className="primary big" onClick={unpause} autoFocus>
              ▶ เล่นต่อ
            </button>
            <button type="button" className="secondary" onClick={() => void saveAndExit()}>
              💾 บันทึกแล้วออก
            </button>
            <button type="button" className="link-button danger-text" onClick={() => void discardAndExit()}>
              ทิ้งชุดนี้ (ข้อที่ตอบแล้วยังอยู่ในสถิติ)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

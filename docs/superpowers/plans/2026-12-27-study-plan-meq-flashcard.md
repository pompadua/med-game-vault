# Study plan + MEQ + Flashcard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** หน้าหลักบอกงานอ่านวันนี้จนถึงวันสอบ และทุก pack มีเกม MEQ กับ Flashcard

**Architecture:** ตรรกะล้วนอยู่ใน `src/core` (มี test) · แผนเป็น JSON ใน `content/` · ติ๊กเก็บใน Dexie v3 · MEQ เป็นโหมดเกมที่ 9 (schema v5) · Flashcard เป็นวิธีแสดง item ความจำเดิมใน PlayPage (`flash=1`)

**Tech Stack:** React 19, Dexie 4, zod 4, vitest

**Spec:** `docs/superpowers/specs/2026-12-27-study-plan-meq-flashcard-design.md`

## Global Constraints
ตามหัวข้อ "ข้อจำกัด" ของ spec · ผ่าน `npm run check` ก่อนบอกว่าเสร็จ · ไม่ push/deploy โดยไม่ถาม

## Review Focus
- อ่านหลังเที่ยงคืน (00:00–03:59) → ยังนับเป็นวันเดิม
- ดึงปฏิทินใหม่แล้วเรื่องย้ายวัน → ติ๊กเดิมอยู่ครบ (id มาจากเรื่อง ไม่ใช่วันที่)
- ไฟล์สำรองเก่าที่ไม่มีข้อมูลติ๊ก → import ได้
- ปิดแอประหว่างทำ MEQ → คำตอบที่พิมพ์ไว้กลับมา
- เลยวันสอบแล้ว → หน้าหลักไม่พังและไม่แสดงวันติดลบ

### Task 1: แผนอ่าน (core)
Files: `src/core/plan.ts`, `content/study-plan.json`, `scripts/validate.ts`, `tests/plan.test.ts`
Produces: `StudyPlan` (zod) = `{version:1, syncedAt, rotation, exams[{id,date,label}], entries[{id,date,title,kind:'read'|'review'|'practice',packIds[],missing?}]}` · `coverage(entry): 'full'|'partial'|'none'` · `planView(plan, done:Set<string>, today): {exams[{..., daysLeft}], today[], overdue[], tomorrow[], read:{done,total,expected}, finished}` · `corePace(items, seen:Set<string>, daysLeft): {total, seen, left, perDay}` · `CORE_TYPES` · `planErrors(plan, knownPackIds): string[]`
- [ ] test: today/overdue/tomorrow, นับวัน 39 จาก 2026-12-27 ถึง 2027-02-04, สอบที่ผ่านแล้วถูกตัด, expected ไม่นับวันนี้, coverage 3 แบบ, corePace ปัดขึ้นและไม่หารศูนย์, planErrors จับ packId ที่ไม่มี + id ซ้ำ + URL ในชื่อ
- [ ] implement → ผ่าน → commit

### Task 2: เก็บการติ๊ก
Files: `src/app/db.ts` (version 3 `planTicks: 'entryId'`), `src/app/repo.ts`, `src/core/srs/model.ts`, `src/core/srs/backup.ts`, `tests/backup.test.ts`, `tests/planTicks.test.ts`
Produces: `PlanTick {entryId, done, updatedAt}` · `setPlanDone(entryId, done, packIds)` (ติ๊ก = เปิดทวน pack ด้วย, เอาติ๊กออก = ไม่ปิด pack) · `ExportFile.planTicks` default `[]`
- [ ] test: ติ๊กเปิด pack, untick ไม่ปิด, export→import คงติ๊ก, ไฟล์เก่าไม่มีฟิลด์ผ่าน, merge เลือก updatedAt ใหม่กว่า → implement → commit

### Task 3: หน้าหลัก + `#/plan`
Files: `src/app/components/StudyToday.tsx`, `src/app/pages/PlanPage.tsx`, `HomePage.tsx`, `App.tsx`, `hooks.ts`, `styles.css`
- [ ] implement → typecheck → ดูในแอปจอมือถือ/กว้าง → commit

### Task 4: Flashcard
Files: `src/app/review/FlipCard.tsx`, `PlayPage.tsx` (`flash=1`, `core=1`, `unseen=1`), `src/core/srs/practice.ts` (`unseenOnly`), `PackPage.tsx`, `PracticePage.tsx`, `tests/practice.test.ts`
- [ ] test unseenOnly → implement → ดูในแอป → commit

### Task 5: MEQ
Files: `src/core/schema/pack.ts` (v5), `migrate.ts`, `items/*`, `games/lookup.ts`, `games/score.ts` (`scoreMeq`), `srs/grading.ts` (`gradeMeq`), `srs/queue.ts`, `validate.ts`, `scripts/validate.ts`, `src/app/games/MeqGame.tsx`, `tests/fixtures/demo-all-modes.json`, skill + commands
Produces: `Meq = gameBase + {title, sourceIds[≥1], parts[3–8]{id, scenario, question, keyPoints[≥1]{id, text, points}}, explanation}` · `gradeMeq({earned,total,elapsedSeconds,targetSeconds}): GradeValue` · `ValidationContext.requireMeq`
- [ ] test เกณฑ์เกรด, migration 4→5, extract เป็น item `meq` long, คิวไม่คืน meq ในวันเดียวกัน, validator (id ซ้ำ, source, ตัวเลขนอก pack, requireMeq) → implement → commit

### Task 6: เนื้อหา MEQ 27 pack
ตามลำดับตารางอ่าน Med ก่อน แล้ว peds/preclinic · อ่านการ์ดที่ใช้จาก pack ก่อนเขียนทุกครั้ง
- [ ] validate 0 error ทุกชุด → commit เป็นชุด → เปิด `requireMeq`

### Task 7: ปิดงาน
- [ ] `/sync-plan`, CLAUDE.md, `npm run check`, ดูในแอปจริง

# UX refresh Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ธีมพาสเทล + ปุ่มใหม่, ตัวกรองคลังติดจอ, เล่นเฉพาะหมวด + นับ FSRS จากหน้า pack, pause/เล่นต่อ, แผนภาพ (schema v4)

**Architecture:** แก้ UI ใน `src/app` ตามเดิม; logic ที่เทสได้อยู่ใน `src/core` (diagram layout/validate, paused-session model); แผนภาพเป็นข้อมูล optional ใน pack วาดด้วย SVG + `@dagrejs/dagre`

**Tech Stack:** React 19, Vite, Dexie, zod 4, Vitest, `@dagrejs/dagre` (MIT)

**Spec:** `docs/superpowers/specs/2026-12-26-ux-refresh-design.md`

## Global Constraints
- ศูนย์บาท: dependency ใหม่ได้เฉพาะ `@dagrejs/dagre` (MIT)
- Dexie: ห้ามแก้ version เก่า (session ที่ pause เก็บใน `kv` ที่มีอยู่ ไม่ต้องเพิ่ม version)
- schema เปลี่ยน → `CURRENT_PACK_SCHEMA_VERSION = 4` + migration 3→4 + test
- `diagram` / `rulebook.diagrams` ไม่รวมใน contentHash
- เสร็จเมื่อ `npm run check` ผ่าน

## Review Focus
- pack v3 เก่า (ไม่มี diagram) ต้องโหลด/validate ผ่าน และ contentHash ของ item เดิมไม่เปลี่ยน → test ใน Task 4
- edge ชี้ node ที่ไม่มี / node id ซ้ำ / cardId ไม่มีจริง → validate error (Task 4)
- session ที่ pause แล้ว item ถูก retire/ลบจาก pack → เล่นต่อโดยข้าม item นั้น (Task 3)
- pause ระหว่าง boss → เวลาไม่เดินขณะ pause (Task 3, ตรวจใน preview)
- ธีมที่เก็บไว้เป็นค่าเก่า `light` → ยังใช้ได้ (map เป็น `default`) (Task 1)

---

### Task 1: ธีม + ปุ่ม + ไอคอนเมนู
**Files:** Modify `src/app/styles.css`, `src/app/pages/SettingsPage.tsx`, `src/app/App.tsx`; Create `src/app/theme.ts`
- [ ] `theme.ts`: `type Theme = 'system'|'default'|'cream'|'mint'|'sky'|'pink'|'lavender'|'peach'|'dark'`, `THEMES: {id,label,swatch}[]`, `readTheme(): Theme` (ค่าเก่า `light`→`default`), `applyTheme(t)` ตั้ง `data-theme`
- [ ] CSS: `:root[data-theme='cream']` ฯลฯ override `--bg --surface --surface-2 --border --accent --accent-soft`
- [ ] Settings: grid ของ swatch แทน segmented 3 ปุ่ม
- [ ] ปุ่ม: `.button-link, button.primary, .chip, .seg` min-height 44px, radius 999px/12px, shadow, `:active` scale(.97); tabbar ไอคอน SVG inline
- [ ] Commit

### Task 2: คลัง sidebar / sticky chips
**Files:** Modify `src/app/pages/VaultPage.tsx`, `src/app/styles.css`
- [ ] layout `.vault-layout` grid: `aside.vault-filters` (sticky top) + list; < 900px aside กลายเป็นแถบ sticky top: search + แถว chip-select เลื่อนแนวนอน
- [ ] Commit

### Task 3: เล่นเฉพาะหมวด + FSRS จากหน้า pack + pause
**Files:** Create `src/core/srs/paused.ts`, `tests/paused.test.ts`; Modify `src/app/pages/PlayPage.tsx`, `PackPage.tsx`, `PracticePage.tsx`, `HomePage.tsx`, `src/app/repo.ts`
**Interfaces (produces):**
- `interface PausedSession { key: string; query: string; itemIds: string[]; index: number; results: {itemId: string; grade: GradeValue}[]; elapsedMs: number; savedAt: string; label: string }`
- `sessionKey(query: URLSearchParams): string` — ตัด `seed` ออก, เรียง param
- `resumeItems(s: PausedSession, items: ReviewItem[]): ReviewItem[]` — คงลำดับ, ข้าม id ที่ไม่มี/retired
- repo: `savePaused(s)`, `getPaused(key)`, `listPaused()`, `clearPaused(key)` (kv key `paused:<key>`)
- [ ] test `sessionKey` ไม่ขึ้นกับลำดับ param/seed; `resumeItems` ข้าม item ที่หายไป
- [ ] implement → test ผ่าน
- [ ] PackPage: ปุ่ม "เล่นหมวดนี้ทั้งหมด" ต่อโหมด (`types=<itemType>`, `n=200`); ทุกลิงก์จากหน้า pack ใส่ `fsrs=1`
- [ ] PlayPage: `countsToFsrs = fsrs==='1'` (ทั้ง practice และ boss); ปุ่ม ⏸ + sheet; ✕ = save; โหลด paused ถ้ามี `resume=1`; boss timer ใช้ elapsed สะสม
- [ ] การ์ด "ค้างไว้ x/y · เล่นต่อ / ทิ้ง" ใน PackPage(games), PracticePage, HomePage
- [ ] Commit

### Task 4: Diagram schema v4 + ตัววาด + skill
**Files:** Modify `src/core/schema/pack.ts`, `src/core/schema/migrate.ts`, `src/core/items/extract.ts`, `src/core/validate.ts`, `src/app/games/*.tsx`, `src/app/pages/PackPage.tsx`, `.claude/skills/med-game-master/SKILL.md`, ทุก pack `schemaVersion: 4`; Create `src/core/diagram.ts`, `src/app/components/Diagram.tsx`, `tests/diagram.test.ts`
**Interfaces:**
- zod `Diagram = { title?: Text, direction?: 'down'|'right', nodes: {id: Slug, label: Text, tone?: 'start'|'step'|'decision'|'danger'|'ok'|'note', cardId?: Slug}[] (2–16), edges: {from: Slug, to: Slug, label?: Text}[] }`
- `gameBase.diagram?: Diagram`; `Rulebook.diagrams?: (Diagram & {id: Slug, title: Text})[]`
- `diagramErrors(d: Diagram, cardIds: Set<string>): string[]`
- `layoutDiagram(d: Diagram): { width; height; nodes: {id,x,y,w,h,lines: string[]}[]; edges: {points: {x,y}[], label?, lx?, ly?}[] }`
- [ ] tests: migrate 3→4; v3 pack hash เท่าเดิมหลังเพิ่ม diagram; diagramErrors จับ edge ผิด/id ซ้ำ/cardId ไม่มี; layout ให้ node ครบ ไม่ทับกัน
- [ ] implement + `<Diagram>` วาด SVG (สีตาม tone ใช้ CSS var) ใน `Analysis` และบนสุดแท็บกติกา
- [ ] SKILL.md: ส่วน "แผนภาพ" (ทุกเกม + rulebook.diagrams 1–3 อัน, ห้ามข้อเท็จจริงใหม่)
- [ ] Commit

### Task 5: แผนภาพตัวอย่าง 2 pack
**Files:** `content/packs/peds/peds-thyroid-disorders.json`, `content/packs/cardio/cardio-heart-failure-adult.json`
- [ ] rulebook.diagrams + diagram ให้ทุกเกม ใช้เฉพาะเนื้อหาใน pack
- [ ] `npm run check` ผ่าน, ตรวจใน preview; Commit

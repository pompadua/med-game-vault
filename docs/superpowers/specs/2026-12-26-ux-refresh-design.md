# UX refresh: คลัง, ปุ่ม, ธีมพาสเทล, แผนภาพ, เล่นเฉพาะหมวด, pause

ผู้ใช้อนุมัติแล้ว 2026-12-26

## ทำไม
ใช้แอปจริงมาระยะหนึ่งแล้วติดขัด: ตัวกรองคลังต้องเลื่อนขึ้นไปบนสุด, ปุ่มกดยาก, อยากได้สีพื้นหลังโทนนุ่ม,
คำอธิบายเป็นข้อความล้วนเห็นภาพยาก, เล่นได้แค่ทุกเกมหรือทีละข้อ, ออกกลางคันแล้วไม่มีอะไรจำไว้/สถิติไม่ขยับ

## เป้าหมาย
1. **คลัง** — จอ ≥ 900px: แถบตัวกรองด้านซ้าย `position: sticky` · จอแคบ: แถบค้นหา + ชิปตัวกรอง (เลื่อนแนวนอน) ติดบนจอ
2. **ปุ่ม** — สูง ≥ 44px, มุมมน, เงาบาง, ยุบเมื่อกด, primary/secondary ชัด, แถบเมนูล่างมีไอคอน
3. **ธีม** — ชุดสีสำเร็จรูป: เดิม · ครีม · มิ้นต์ · ฟ้าพาสเทล · ชมพูพาสเทล · ลาเวนเดอร์ · พีช · มืด (+ ตามระบบ) เก็บใน localStorage `mgv-theme`
4. **เล่นเฉพาะหมวด** — ปุ่ม "เล่นหมวดนี้ทั้งหมด" ต่อโหมดในแท็บเกม (`/play?types=<itemType>`)
5. **นับ FSRS** — ทุกการเล่นที่เริ่มจากหน้า pack นับเข้า FSRS (`/play?...&fsrs=1`, session `practice`, countsToFsrs true) · หน้า "ฝึกนอกตาราง" ไม่นับเหมือนเดิม
6. **Pause** — ปุ่ม ⏸ (เล่นต่อ / บันทึกแล้วออก / ทิ้งชุดนี้) · ✕ บันทึกอัตโนมัติ · เก็บใน IndexedDB `kv` key `paused:<sessionKey>` · การ์ด "ค้างไว้ x/y · เล่นต่อ" บนหน้า pack, ฝึก, หน้าหลัก · boss หยุดนับเวลาตอน pause
7. **แผนภาพ** — schema v4: `Diagram` (nodes + edges + label บนลูกศร + tone) optional ที่ทุกเกม (`diagram`) และ `rulebook.diagrams[]` · แสดงบนสุดของ post-game analysis และบนสุดของแท็บกติกา · ไม่รวมใน contentHash · แก้ skill ให้ pack ใหม่มีแผนภาพ · ใส่ตัวอย่าง 2 pack (`peds-thyroid-disorders`, `cardio-heart-failure-adult`)

## ไม่ทำ (non-goals)
- ไม่มีตัวเลือกสีอิสระ (ชุดสำเร็จรูปเพื่อรักษา contrast)
- ไม่เติมแผนภาพให้ 25 pack ที่เหลือในรอบนี้
- ไม่ sync session ที่ pause ข้ามเครื่อง (อยู่ในเครื่องเท่านั้น)

## Anti-goals
- แผนภาพห้ามเพิ่มข้อเท็จจริงใหม่ — ใช้เฉพาะเนื้อหาที่มีใน pack แล้ว (ตัวเลขต้องตรงกับที่มี sourceId)
- แก้แผนภาพต้องไม่ทำให้ขึ้น "เนื้อหาอัปเดต" / ไม่เปลี่ยน review item ID

## ข้อจำกัด
ศูนย์บาท, offline/PWA, Dexie ห้ามแก้ version เก่า, schema เปลี่ยน = เพิ่ม version + migration + test

## Approaches (แผนภาพ)
- ก. ตัววาดเองล้วน — ไม่มี dependency แต่ layout กิ่งแยก/รวมไม่สวย
- **ข. `@dagrejs/dagre` (MIT ~30KB) จัด layout + วาด SVG เอง — เลือกอันนี้**: layout ดี, เล็ก, offline, สีตามธีม
- ค. Mermaid — ครบแต่ > 600KB ช้าบนมือถือ คุมสีธีมยาก

## ทิ้งไว้ให้ผู้สร้าง (Claude's calls)
- รูปแบบ Diagram: `{ title?, direction?: 'down'|'right', nodes: [{id,label,tone?: start|step|decision|danger|ok|note, cardId?}], edges: [{from,to,label?}] }` จำกัด 2–16 nodes
- validate: edge ต้องอ้าง node ที่มีอยู่, node id ไม่ซ้ำ, cardId ต้องมีจริง
- ปุ่ม pause/การ์ดเล่นต่อ: 1 session ที่ค้างต่อ 1 sessionKey (pack ที่เล่น / practice / boss) เก็บ item id ตามลำดับ + index + ผลที่ได้ + เวลาที่ใช้

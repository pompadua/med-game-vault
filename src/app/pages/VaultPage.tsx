import { useMemo } from 'react';
import { ITEM_TYPE_LABEL, type ItemType } from '../../core/items/types';
import { computeProgress, type Progress } from '../../core/srs/progress';
import { filterPacks, type PackRuntimeStats, type VaultFilters } from '../../core/vaultFilter';
import type { PackIndexEntry } from '../../core/vaultIndex';
import { Badge, formatDate, StatusBadge, STATUS_LABEL } from '../components/ui';
import { rotationLabel, subjectLabel, taxonomy, vaultIndex } from '../data/vault';
import { useItems, usePackPrefs, useReviewData } from '../hooks';
import { href, navigate } from '../router';

function readFilters(q: URLSearchParams): VaultFilters {
  const review = q.get('review');
  return {
    q: q.get('q') ?? undefined,
    subject: q.get('subject') ?? undefined,
    rotation: q.get('rotation') ?? undefined,
    tag: q.get('tag') ?? undefined,
    status: q.get('status') ?? undefined,
    review: review === 'on' || review === 'off' ? review : undefined,
    due: q.get('due') === '1' || undefined,
  };
}

/** ความคืบหน้าราย pack จาก IndexedDB */
export function usePackProgress(): Map<string, Progress> | undefined {
  const data = useReviewData();
  const all = useItems();
  return useMemo(() => {
    if (!data || !all) return undefined;
    const now = new Date();
    const out = new Map<string, Progress>();
    for (const entry of vaultIndex.packs) {
      const items = all.items.filter((i) => i.packId === entry.id);
      const logs = data.logs.filter((l) => l.packId === entry.id);
      out.set(entry.id, computeProgress(items, data.states, logs, now));
    }
    return out;
  }, [data, all]);
}

export function VaultPage({ query }: { query: URLSearchParams }) {
  const filters = readFilters(query);
  const weak = query.get('weak') === '1';
  const prefs = usePackPrefs();
  const data = useReviewData();
  const progress = usePackProgress();

  const stats = useMemo(() => {
    const m = new Map<string, PackRuntimeStats>();
    for (const [id, p] of progress ?? []) m.set(id, { dueCount: p.due, accuracy: p.accuracy });
    return m;
  }, [progress]);
  const packs = filterPacks(vaultIndex.packs, { ...filters, weakBelow: weak && data ? data.settings.weakThreshold : undefined }, prefs, stats);

  const update = (patch: Record<string, string | undefined>) => {
    const next: Record<string, string | undefined> = {};
    for (const [k, v] of query.entries()) next[k] = v;
    Object.assign(next, patch);
    navigate('/vault', next, true);
  };

  const usedSubjects = [...new Set(vaultIndex.packs.map((p) => p.subject))];
  const usedRotations = [...new Set(vaultIndex.packs.map((p) => p.rotation))];
  const usedTags = [...new Set(vaultIndex.packs.flatMap((p) => p.tags))].sort();
  const anyFilter = [...query.keys()].length > 0;

  const subjects = taxonomy.subjects.filter((s) => usedSubjects.includes(s.id)).map((s) => ({ id: s.id, label: s.th }));
  const rotations = taxonomy.rotations.filter((r) => usedRotations.includes(r.id)).map((r) => ({ id: r.id, label: r.th }));
  const tags = usedTags.map((t) => ({ id: t, label: `#${t}` }));
  const statuses = Object.entries(STATUS_LABEL).map(([id, label]) => ({ id, label }));
  const reviewOpts = [
    { id: 'on', label: 'เปิดทวนอยู่' },
    { id: 'off', label: 'พักไว้' },
  ];
  const groups: FilterGroup[] = [
    { key: 'subject', label: 'Subject', all: 'ทุก subject', options: subjects, value: filters.subject },
    { key: 'rotation', label: 'Rotation', all: 'ทุก rotation', options: rotations, value: filters.rotation },
    { key: 'status', label: 'สถานะ', all: 'ทุกสถานะ', options: statuses, value: filters.status },
    { key: 'review', label: 'การทวน', all: 'ทวน: ทั้งหมด', options: reviewOpts, value: filters.review },
    { key: 'tag', label: 'Tag', all: 'ทุก tag', options: tags, value: filters.tag },
  ];
  const toggles = (
    <>
      <button type="button" className="chip" aria-pressed={!!filters.due} onClick={() => update({ due: filters.due ? undefined : '1' })}>
        ⏰ ครบกำหนด
      </button>
      <button type="button" className="chip" aria-pressed={weak} onClick={() => update({ weak: weak ? undefined : '1' })}>
        🎯 จุดอ่อน &lt; {Math.round((data?.settings.weakThreshold ?? 0.8) * 100)}%
      </button>
    </>
  );
  const search = (
    <input
      className="search"
      type="search"
      inputMode="search"
      placeholder="ค้นหา เช่น หัวใจ, HFrEF, ARNI…"
      value={filters.q ?? ''}
      onChange={(e) => update({ q: e.target.value || undefined })}
      aria-label="ค้นหา pack"
    />
  );

  return (
    <div className="page vault">
      <header className="page-head">
        <h1>คลัง</h1>
        <p className="muted">
          {packs.length === vaultIndex.packs.length ? `${vaultIndex.packs.length} pack` : `แสดง ${packs.length} จาก ${vaultIndex.packs.length} pack`}
        </p>
      </header>

      <div className="vault-layout">
        {/* จอกว้าง: แถบข้างที่ตามลงมาตอนเลื่อน */}
        <aside className="vault-side" aria-label="ตัวกรอง">
          {search}
          <div className="chips">{toggles}</div>
          {groups.map((g) => (
            <section key={g.key} className="filter-group">
              <h2>{g.label}</h2>
              <div className="chips">
                <button type="button" className="chip" aria-pressed={!g.value} onClick={() => update({ [g.key]: undefined })}>
                  ทั้งหมด
                </button>
                {g.options.map((o) => (
                  <button key={o.id} type="button" className="chip" aria-pressed={g.value === o.id} onClick={() => update({ [g.key]: g.value === o.id ? undefined : o.id })}>
                    {o.label}
                  </button>
                ))}
              </div>
            </section>
          ))}
          {anyFilter && (
            <button type="button" className="link-button" onClick={() => navigate('/vault', {}, true)}>
              ล้างตัวกรอง
            </button>
          )}
        </aside>

        {/* จอแคบ: ช่องค้นหา + ชิปตัวกรองติดบนจอ */}
        <div className="vault-bar">
          {search}
          <div className="chip-scroll" role="group" aria-label="ตัวกรอง">
            {toggles}
            {groups.map((g) => (
              <select key={g.key} className={g.value ? 'chip chip-select active' : 'chip chip-select'} value={g.value ?? ''} onChange={(e) => update({ [g.key]: e.target.value || undefined })} aria-label={g.label}>
                <option value="">{g.all}</option>
                {g.options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            ))}
            {anyFilter && (
              <button type="button" className="chip" onClick={() => navigate('/vault', {}, true)}>
                ✕ ล้าง
              </button>
            )}
          </div>
        </div>

        <div className="vault-main">
          <ul className="pack-list">
            {packs.map((p) => (
              <li key={p.id}>
                <PackCard entry={p} enabled={prefs.get(p.id) ?? false} progress={progress?.get(p.id)} />
              </li>
            ))}
          </ul>
          {packs.length === 0 && <p className="empty">ไม่พบ pack ที่ตรงกับเงื่อนไข</p>}
        </div>
      </div>
    </div>
  );
}

interface FilterGroup {
  key: string;
  label: string;
  all: string;
  options: { id: string; label: string }[];
  value: string | undefined;
}

const pct = (v: number | undefined) => (v === undefined ? '—' : `${Math.round(v * 100)}%`);

function PackCard({ entry, enabled, progress: p }: { entry: PackIndexEntry; enabled: boolean; progress: Progress | undefined }) {
  const top = (Object.entries(entry.countsByType) as [ItemType, number][])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([t, n]) => `${ITEM_TYPE_LABEL[t]} ${n}`)
    .join(' · ');
  const total = p?.total || entry.itemCount;
  const seg = (n: number) => `${(100 * n) / Math.max(1, total)}%`;
  return (
    <a className="pack-card" href={href(`/pack/${entry.id}`)}>
      <div className="pack-card-head">
        <h2>{entry.title}</h2>
        <StatusBadge status={entry.status} />
      </div>
      <div className="badges">
        <Badge tone="accent">{subjectLabel(entry.subject)}</Badge>
        <Badge tone="muted">{rotationLabel(entry.rotation)}</Badge>
        <Badge tone={enabled ? 'accent' : 'muted'}>{enabled ? 'เปิดทวน' : 'พักไว้'}</Badge>
        {p && p.due > 0 && <Badge tone="warn">ครบกำหนด {p.due}</Badge>}
        {p && p.leeches > 0 && <Badge tone="warn">leech {p.leeches}</Badge>}
      </div>
      <div className="progress-bar" aria-hidden="true">
        <span className="seg-review" style={{ width: seg(p?.review ?? 0) }} />
        <span className="seg-learning" style={{ width: seg(p?.learning ?? 0) }} />
      </div>
      <div className="progress-row" aria-label="ความคืบหน้า">
        <span>
          <strong>{p?.newCount ?? entry.itemCount}</strong> ใหม่
        </span>
        <span>
          <strong>{p?.learning ?? 0}</strong> กำลังเรียน
        </span>
        <span>
          <strong>{p?.review ?? 0}</strong> ทวน
        </span>
      </div>
      <p className="muted small">{top}</p>
      <p className="muted small">
        ทวนล่าสุด {formatDate(p?.lastReviewedAt)} · retention {pct(p?.retention)} · แม่น {pct(p?.accuracy)} · verified {formatDate(entry.verifiedAt)}
      </p>
    </a>
  );
}

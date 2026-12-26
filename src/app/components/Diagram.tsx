import { useEffect, useId, useMemo, useRef } from 'react';
import { layoutDiagram } from '../../core/diagram';
import type { Diagram } from '../../core/schema/pack';

type Pt = { x: number; y: number };

/** เส้นโค้งนุ่มผ่านจุดของ dagre (ใช้จุดกลางเป็นจุดควบคุม) */
function curve(points: Pt[]): string {
  if (points.length === 0) return '';
  const [first, ...rest] = points;
  let d = `M${first!.x},${first!.y}`;
  for (let i = 0; i < rest.length - 1; i++) {
    const p = rest[i]!;
    const q = rest[i + 1]!;
    d += ` Q${p.x},${p.y} ${(p.x + q.x) / 2},${(p.y + q.y) / 2}`;
  }
  const last = rest[rest.length - 1];
  if (last) d += ` L${last.x},${last.y}`;
  return d;
}

/**
 * แผนภาพกล่อง + ลูกศร (วาด SVG เอง, จัดตำแหน่งด้วย dagre)
 * สีกล่องตาม tone ใช้ตัวแปรสีของธีม จึงเปลี่ยนตามชุดสีพื้นหลังอัตโนมัติ
 */
export function DiagramView({ diagram, onOpenCard, title }: { diagram: Diagram; onOpenCard?: (cardId: string) => void; title?: string }) {
  const marker = useId().replace(/:/g, '');
  const layout = useMemo(() => layoutDiagram(diagram), [diagram]);
  const tone = new Map(diagram.nodes.map((n) => [n.id, n.tone ?? 'step']));
  const cardOf = new Map(diagram.nodes.map((n) => [n.id, n.cardId]));
  const heading = title ?? diagram.title;
  // แผนภาพกว้างกว่าจอ: เปิดมาให้อยู่กึ่งกลาง (กล่องเริ่มต้นมักอยู่ตรงกลางบนสุด)
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (el && el.scrollWidth > el.clientWidth) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  }, [layout]);
  return (
    <figure className="diagram">
      {heading && <figcaption className="diagram-title">{heading}</figcaption>}
      <div className="diagram-scroll" ref={scroller}>
        <svg
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          // จอแคบ: ย่อได้ถึงราว 70% แล้วเลื่อนดูด้านข้างแทน (ตัวหนังสือจะได้ไม่เล็กจนอ่านไม่ออก)
          style={{ width: layout.width, maxWidth: '100%', minWidth: Math.round(layout.width * 0.7), height: 'auto' }}
          role="img"
          aria-label={heading ?? 'แผนภาพ'}
        >
          <defs>
            <marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" className="diagram-arrowhead" />
            </marker>
          </defs>
          {layout.edges.map((e, i) => (
            <g key={i}>
              <path d={curve(e.points)} className="diagram-edge" markerEnd={`url(#${marker})`} />
              {e.label && e.lx !== undefined && e.ly !== undefined && (
                <text className="diagram-edge-label" x={e.lx} y={e.ly - ((e.label.length - 1) * 15) / 2} textAnchor="middle" dominantBaseline="middle">
                  {e.label.map((l, j) => (
                    <tspan key={j} x={e.lx} dy={j === 0 ? 0 : 15}>
                      {l}
                    </tspan>
                  ))}
                </text>
              )}
            </g>
          ))}
          {layout.nodes.map((n) => {
            const cardId = cardOf.get(n.id);
            const clickable = !!cardId && !!onOpenCard;
            const cy = n.y + n.h / 2 - ((n.lines.length - 1) * 18) / 2;
            return (
              <g
                key={n.id}
                className={`diagram-node tone-${tone.get(n.id)}${clickable ? ' clickable' : ''}`}
                onClick={clickable ? () => onOpenCard!(cardId!) : undefined}
                onKeyDown={clickable ? (ev) => (ev.key === 'Enter' || ev.key === ' ') && onOpenCard!(cardId!) : undefined}
                tabIndex={clickable ? 0 : undefined}
                role={clickable ? 'button' : undefined}
              >
                <rect x={n.x} y={n.y} width={n.w} height={n.h} rx={tone.get(n.id) === 'decision' ? 18 : 10} />
                <text x={n.x + n.w / 2} y={cy} textAnchor="middle" dominantBaseline="middle">
                  {n.lines.map((l, j) => (
                    <tspan key={j} x={n.x + n.w / 2} dy={j === 0 ? 0 : 18}>
                      {l}
                    </tspan>
                  ))}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </figure>
  );
}

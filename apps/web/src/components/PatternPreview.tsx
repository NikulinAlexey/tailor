import { useMemo } from 'react';
import {
  arrangePieces,
  polygonBBox,
  polygonCentroid,
  type FabricKind,
  type PatternSet,
  type Pt,
} from '@tailor/pattern-engine';

const FABRIC_FILL: Record<FabricKind, string> = {
  main: '#F6E7DA',
  lining: '#E2EAF2',
  interfacing: '#EFE9DC',
  other: '#E6EFE0',
};

function pointsAttr(points: Pt[], ox: number, oy: number): string {
  return points.map((p) => `${(p.x + ox).toFixed(2)},${(p.y + oy).toFixed(2)}`).join(' ');
}

interface PatternPreviewProps {
  pattern: PatternSet;
  seamAllowance: number;
}

/** Обзорный чертёж всех деталей: линия реза, линия шва, долевая, подписи. */
export function PatternPreview({ pattern, seamAllowance }: PatternPreviewProps) {
  const arrangement = useMemo(
    () => arrangePieces(pattern.pieces, seamAllowance, 150, 7),
    [pattern.pieces, seamAllowance],
  );

  const pad = 6;
  const vbW = arrangement.width + pad * 2;
  const vbH = arrangement.height + pad * 2;

  return (
    <svg
      className="pattern-svg"
      viewBox={`${-pad} ${-pad} ${vbW} ${vbH}`}
      role="img"
      aria-label={`Предпросмотр лекал: ${pattern.title}`}
      style={{ aspectRatio: `${vbW} / ${vbH}` }}
    >
      <rect x={-pad} y={-pad} width={vbW} height={vbH} fill="#FFFDF9" />
      {arrangement.items.map(({ piece, cutOutline, offset }) => {
        const ox = offset.x;
        const oy = offset.y;
        const bbox = polygonBBox(cutOutline);
        const center = polygonCentroid(cutOutline);
        const width = bbox.maxX - bbox.minX;
        const small = width < 9.5;
        const cx = center.x + ox;
        const cy = center.y + oy;
        const labelY = small ? bbox.maxY + oy + 2.5 : cy - 0.35;
        const nameSize = small ? 1.35 : 1.75;
        const subSize = small ? 1.1 : 1.35;

        // Стрелка долевой
        const gFrom = { x: piece.grainline.from.x + ox, y: piece.grainline.from.y + oy };
        const gTo = { x: piece.grainline.to.x + ox, y: piece.grainline.to.y + oy };
        const gdx = gTo.x - gFrom.x;
        const gdy = gTo.y - gFrom.y;
        const glen = Math.hypot(gdx, gdy) || 1;
        const dir = { x: gdx / glen, y: gdy / glen };
        const perp = { x: -dir.y, y: dir.x };
        const headLen = Math.min(1.5, Math.max(0.7, glen * 0.24));
        const headHalf = headLen * 0.42;
        const base = { x: gTo.x - dir.x * headLen, y: gTo.y - dir.y * headLen };
        const head = [
          gTo,
          { x: base.x + perp.x * headHalf, y: base.y + perp.y * headHalf },
          { x: base.x - perp.x * headHalf, y: base.y - perp.y * headHalf },
        ];

        return (
          <g key={piece.id}>
            <title>{`${piece.name} — ${piece.count} шт.`}</title>
            <polygon
              points={pointsAttr(cutOutline, ox, oy)}
              fill={FABRIC_FILL[piece.fabric]}
              stroke="#2B2723"
              strokeWidth={0.26}
              strokeLinejoin="round"
            />
            <polygon
              points={pointsAttr(piece.outline, ox, oy)}
              fill="none"
              stroke="#8A7F72"
              strokeWidth={0.13}
              strokeDasharray="0.55 0.4"
              strokeLinejoin="round"
            />
            <line
              x1={gFrom.x}
              y1={gFrom.y}
              x2={gTo.x}
              y2={gTo.y}
              stroke="#5E564D"
              strokeWidth={0.16}
              strokeLinecap="round"
            />
            <polygon points={pointsAttr(head, 0, 0)} fill="#5E564D" />
            <text
              x={cx}
              y={labelY}
              textAnchor="middle"
              fontFamily="'PT Sans', sans-serif"
              fontSize={nameSize}
              fontWeight={700}
              fill="#2B2723"
            >
              {piece.name}
            </text>
            <text
              x={cx}
              y={labelY + nameSize * 1.18}
              textAnchor="middle"
              fontFamily="'PT Sans', sans-serif"
              fontSize={subSize}
              fill="#7C7266"
            >
              {`${piece.count} шт.${piece.mirror ? ' · зеркально' : ''}`}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

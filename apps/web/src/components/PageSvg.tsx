import { LINE_STYLES, type LayoutElement, type LayoutPage } from '@tailor/pdf';

const PT_TO_CM = 2.54 / 72;

function renderElement(el: LayoutElement, key: number) {
  if (el.type === 'polyline') {
    const st = LINE_STYLES[el.style];
    return (
      <polyline
        key={key}
        points={el.points.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' ')}
        fill="none"
        stroke={st.color}
        strokeWidth={st.width * PT_TO_CM}
        strokeDasharray={st.dash ? st.dash.map((d) => (d * PT_TO_CM).toFixed(3)).join(' ') : undefined}
        strokeLinecap={st.cap}
        strokeLinejoin="round"
      />
    );
  }

  if (el.type === 'rect') {
    const st = el.stroke ? LINE_STYLES[el.stroke] : undefined;
    const strokeWidth = el.stroke ? (el.strokeWidth ?? st!.width) * PT_TO_CM : undefined;
    return (
      <rect
        key={key}
        x={el.x}
        y={el.y}
        width={el.w}
        height={el.h}
        fill={el.fill ?? 'none'}
        fillOpacity={el.fill ? (el.fillOpacity ?? 1) : undefined}
        stroke={el.stroke ? (el.strokeColor ?? st!.color) : 'none'}
        strokeWidth={strokeWidth}
        strokeDasharray={st?.dash ? st.dash.map((d) => (d * PT_TO_CM).toFixed(3)).join(' ') : undefined}
      />
    );
  }

  const anchor = el.align === 'center' ? 'middle' : el.align === 'right' ? 'end' : 'start';
  return (
    <text
      key={key}
      x={el.x}
      y={el.y}
      fontFamily="'PT Sans', sans-serif"
      fontSize={el.size * PT_TO_CM}
      fontWeight={el.bold ? 700 : 400}
      fill={el.color ?? '#2B2723'}
      textAnchor={anchor}
    >
      {el.text}
    </text>
  );
}

/** Векторный предпросмотр страницы PDF (та же геометрия, что уходит в pdf-lib). */
export function PageSvg({ page }: { page: LayoutPage }) {
  const isPortrait = page.height > page.width;
  return (
    <svg
      className="page-svg"
      viewBox={`0 0 ${page.width} ${page.height}`}
      role="img"
      aria-label={page.meta.title}
      style={{ aspectRatio: `${page.width} / ${page.height}`, maxWidth: isPortrait ? 'min(100%, 600px)' : '100%' }}
    >
      <rect x={0} y={0} width={page.width} height={page.height} fill="#FFFFFF" />
      {page.elements.map((el, i) => renderElement(el, i))}
    </svg>
  );
}

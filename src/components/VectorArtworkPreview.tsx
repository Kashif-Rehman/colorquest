import React from 'react';
import { PureVectorScene, VECTOR_H, VECTOR_W } from '../data/vectorScenes';

interface VectorArtworkPreviewProps {
  scene: PureVectorScene;
  /** Optional completed region ids; when omitted and `showCompleted` is true, renders full artwork */
  completedIds?: number[];
  showCompleted?: boolean;
  className?: string;
}

export const VectorArtworkPreview: React.FC<VectorArtworkPreviewProps> = ({
  scene,
  completedIds,
  showCompleted = true,
  className = 'w-full h-full block',
}) => {
  const completedSet = React.useMemo(() => new Set(completedIds ?? []), [completedIds]);

  const vw = scene.width ?? VECTOR_W;
  const vh = scene.height ?? VECTOR_H;

  return (
    <svg
      viewBox={`0 0 ${vw} ${vh}`}
      preserveAspectRatio="xMidYMid slice"
      shapeRendering="geometricPrecision"
      aria-label={scene.title}
      className={className}
    >
      <defs>
        {scene.gradients.map((g) =>
          g.kind === 'radial' ? (
            <radialGradient
              key={g.id}
              id={`prev-${g.id}`}
              cx={g.cx ?? '50%'}
              cy={g.cy ?? '50%'}
              r={g.r ?? '50%'}
            >
              {g.stops.map((st, idx) => (
                <stop
                  key={idx}
                  offset={st.offset}
                  stopColor={st.color}
                  stopOpacity={st.opacity}
                />
              ))}
            </radialGradient>
          ) : (
            <linearGradient
              key={g.id}
              id={`prev-${g.id}`}
              x1={g.x1 ?? '0%'}
              y1={g.y1 ?? '0%'}
              x2={g.x2 ?? '0%'}
              y2={g.y2 ?? '100%'}
            >
              {g.stops.map((st, idx) => (
                <stop
                  key={idx}
                  offset={st.offset}
                  stopColor={st.color}
                  stopOpacity={st.opacity}
                />
              ))}
            </linearGradient>
          )
        )}
      </defs>
      <rect width={vw} height={vh} fill="#FAF6EE" />
      {scene.shapes.map((sh) => {
        const painted = showCompleted || completedSet.has(sh.id);
        const fillUrl = sh.fill.startsWith('url(#')
          ? sh.fill.replace('url(#', 'url(#prev-')
          : sh.fill;
        return (
          <path
            key={sh.id}
            d={sh.d}
            fill={painted ? fillUrl : '#FAF6EE'}
            fillRule={sh.fillRule ?? 'nonzero'}
            transform={sh.transform}
            stroke={
              painted
                ? sh.keepInkWhenDone
                  ? '#181410'
                  : 'none'
                : '#181410'
            }
            strokeWidth={painted ? (sh.keepInkWhenDone ? 1.4 : 0) : 1.75 * (sh.strokeScale ?? 1)}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        );
      })}
      {scene.decorations.map((dec, idx) => (
        <path
          key={idx}
          d={dec.d}
          transform={dec.transform}
          fill={dec.fill ?? 'none'}
          stroke={dec.strokeColor ?? '#181410'}
          strokeWidth={dec.strokeWidth ?? 1.6}
          strokeOpacity={dec.opacity ?? 0.9}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
};

import React from 'react';
import { LetterCode, SceneDef, SceneRegion } from '../types';
import { UNPAINTED_HEX, isRegionPainted, letterToNumber } from '../data/palettes';

interface SceneSvgProps {
  scene: SceneDef;
  fills: Record<string, string>;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  interactive?: boolean;
  showLabels?: boolean;
  hideLabelsAfterFill?: boolean;
  highlightLetter?: LetterCode | null;
  onRegionClick?: (region: SceneRegion) => void;
  onRegionHover?: (region: SceneRegion | null) => void;
  className?: string;
}

export function SceneSvg({
  scene,
  fills,
  svgRef,
  interactive = false,
  showLabels = true,
  hideLabelsAfterFill = true,
  highlightLetter = null,
  onRegionClick,
  onRegionHover,
  className = 'w-full h-full block',
}: SceneSvgProps) {
  return (
    <svg
      ref={svgRef}
      viewBox={scene.viewBox}
      className={className}
      role="img"
      aria-label={`${scene.title} paint by numbers scene`}
      preserveAspectRatio="xMidYMid slice"
    >
      {scene.regions.map((region) => {
        const fill = fills[region.id] || UNPAINTED_HEX;
        const isTarget = Boolean(interactive && highlightLetter && region.letter === highlightLetter);
        const commonProps = {
          className: interactive ? `paint-region${isTarget ? ' target-highlight' : ''}` : undefined,
          fill,
          stroke: isTarget ? '#A13516' : '#31302B',
          strokeWidth: isTarget ? 4.5 : (region.strokeWidth ?? 2.5),
          strokeDasharray: region.strokeDasharray,
          strokeLinejoin: 'round' as const,
          onClick: interactive && onRegionClick ? () => onRegionClick(region) : undefined,
          onMouseEnter: interactive && onRegionHover ? () => onRegionHover(region) : undefined,
          onMouseLeave: interactive && onRegionHover ? () => onRegionHover(null) : undefined,
          'data-letter': region.letter,
          'data-name': region.name,
        };

        if (region.kind === 'rect') {
          return (
            <rect
              key={region.id}
              x={region.x}
              y={region.y}
              width={region.width}
              height={region.height}
              rx={region.rx}
              {...commonProps}
            />
          );
        }
        if (region.kind === 'circle') {
          return <circle key={region.id} cx={region.cx} cy={region.cy} r={region.r} {...commonProps} />;
        }
        if (region.kind === 'ellipse') {
          return (
            <ellipse
              key={region.id}
              cx={region.cx}
              cy={region.cy}
              rx={region.rx}
              ry={region.ry}
              {...commonProps}
            />
          );
        }
        if (region.kind === 'polygon') {
          return <polygon key={region.id} points={region.points} {...commonProps} />;
        }
        return <path key={region.id} d={region.d} {...commonProps} />;
      })}

      {scene.decorations.map((dec, idx) => {
        if (dec.kind === 'line') {
          return (
            <line
              key={`dec-${idx}`}
              x1={dec.x1}
              y1={dec.y1}
              x2={dec.x2}
              y2={dec.y2}
              stroke={dec.stroke ?? '#31302B'}
              strokeWidth={dec.strokeWidth ?? 2.5}
              strokeLinecap="round"
              opacity={dec.opacity ?? 1}
              pointerEvents="none"
            />
          );
        }
        if (dec.kind === 'circle') {
          return (
            <circle
              key={`dec-${idx}`}
              cx={dec.cx}
              cy={dec.cy}
              r={dec.r}
              fill={dec.fill ?? 'none'}
              stroke={dec.stroke ?? '#31302B'}
              strokeWidth={dec.strokeWidth ?? 2}
              opacity={dec.opacity ?? 1}
              pointerEvents="none"
            />
          );
        }
        return (
          <path
            key={`dec-${idx}`}
            d={dec.d}
            fill={dec.fill ?? 'none'}
            stroke={dec.stroke ?? '#8B716A'}
            strokeWidth={dec.strokeWidth ?? 2}
            strokeDasharray={dec.strokeDasharray}
            strokeLinecap="round"
            opacity={dec.opacity ?? 1}
            pointerEvents="none"
          />
        );
      })}

      {showLabels &&
        scene.regions.map((region) => {
          const painted = isRegionPainted(fills[region.id]);
          const opacity = painted ? (hideLabelsAfterFill ? 0.16 : 0.72) : 0.92;
          return (
            <text
              key={`lbl-${region.id}`}
              x={region.labelX}
              y={region.labelY}
              className="alpha-label"
              fontSize={interactive ? 17 : 15}
              style={{
                opacity,
                paintOrder: 'stroke',
                stroke: painted ? 'rgba(255,255,255,0.65)' : 'rgba(250,246,238,0.8)',
                strokeWidth: 3.5,
                strokeLinejoin: 'round',
              }}
            >
              {letterToNumber(region.letter)}
            </text>
          );
        })}
    </svg>
  );
}

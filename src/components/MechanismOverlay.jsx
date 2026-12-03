import { useRef } from 'react';
import { directionAt, HEIGHT, WIDTH } from '../logic/field';

const origin = { x: 115, y: 500 };
const clamp = (value, max) => Math.min(max, Math.max(0, value));

function FieldVectors({ rule, time }) {
  return <g className="field-vectors" aria-hidden="true">
    {Array.from({ length: 72 }, (_, index) => {
      const x = 70 + index % 9 * 95;
      const y = 66 + Math.floor(index / 9) * 76;
      const vector = directionAt(x, y, rule, time);
      const endX = x + vector.x * 20;
      const endY = y + vector.y * 20;
      const backX = endX - vector.x * 6;
      const backY = endY - vector.y * 6;
      return <path key={index} d={`M${x} ${y}L${endX} ${endY}M${backX - vector.y * 3} ${backY + vector.x * 3}L${endX} ${endY}L${backX + vector.y * 3} ${backY - vector.x * 3}`} />;
    })}
  </g>;
}

function OverlayLabel({ x, y, children }) {
  return <text className="overlay-label" x={x} y={y} aria-hidden="true">{children}</text>;
}

export function MechanismOverlay({ rule, time, candidate, onChange }) {
  const svg = useRef(null);
  const gesture = useRef(null);
  const { mode, center, radius, direction, guide } = rule;

  function toPoint(event) {
    const transform = svg.current.getScreenCTM()?.inverse();
    if (!transform) return center;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform);
    return { x: clamp(point.x, WIDTH), y: clamp(point.y, HEIGHT) };
  }

  function start(event, kind, index) {
    if (event.button !== 0 || gesture.current) return;
    event.stopPropagation();
    svg.current.setPointerCapture(event.pointerId);
    gesture.current = { kind, index, pointerId: event.pointerId, start: toPoint(event), points: [] };
    if (kind === 'draw') gesture.current.points.push(gesture.current.start);
  }

  function move(event) {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const point = toPoint(event);
    if (active.kind === 'draw') {
      const previous = active.points.at(-1);
      if (Math.hypot(point.x - previous.x, point.y - previous.y) < 12 || active.points.length >= 48) return;
      active.points.push(point);
      onChange({ ...rule, guide: [...active.points] });
      return;
    }
    if (active.kind === 'center') onChange({ ...rule, center: point });
    if (active.kind === 'radius') onChange({ ...rule, radius: Math.max(30, Math.min(350, Math.hypot(point.x - center.x, point.y - center.y))) });
    if (active.kind === 'direction') onChange({ ...rule, direction: point });
    if (active.kind === 'point') onChange({ ...rule, guide: guide.map((value, index) => index === active.index ? point : value) });
  }

  function keyboard(event, kind, index) {
    const step = event.shiftKey ? 20 : 5;
    const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (!delta) return;
    event.preventDefault();
    const nudge = (point) => ({ x: clamp(point.x + delta[0], WIDTH), y: clamp(point.y + delta[1], HEIGHT) });
    if (kind === 'center') onChange({ ...rule, center: nudge(center) });
    if (kind === 'radius') onChange({ ...rule, radius: Math.max(30, Math.min(350, radius + delta[0] - delta[1])) });
    if (kind === 'direction') onChange({ ...rule, direction: nudge(direction) });
    if (kind === 'point') onChange({ ...rule, guide: guide.map((point, i) => i === index ? nudge(point) : point) });
  }

  function handle(point, label, kind, index) {
    return <g key={label} className="overlay-handle" tabIndex="0" role="button" aria-label={label} onPointerDown={(event) => start(event, kind, index)} onKeyDown={(event) => keyboard(event, kind, index)}>
      <circle cx={point.x} cy={point.y} r="17" className="handle-hit" />
      <circle cx={point.x} cy={point.y} r={kind === 'center' ? 9 : 6} className="handle-rim" />
      {kind === 'center' && <path d={`M${point.x - 4} ${point.y}h8M${point.x} ${point.y - 4}v8`} className="handle-mark" />}
    </g>;
  }

  const xSide = center.x < WIDTH * .75 ? 1 : -1;
  const ySide = center.y > HEIGHT * .4 ? -1 : 1;
  const radiusHandle = { x: center.x + xSide * radius * .7071, y: center.y + ySide * radius * .7071 };
  return <svg ref={svg} className={`mechanism-overlay ${mode} ${candidate ? 'candidate' : ''}`} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-label="In-place logic overlay"
    onPointerDown={(event) => { if (mode === 'guide') start(event, 'draw'); }}
    onPointerMove={move}
    onLostPointerCapture={() => { gesture.current = null; }}>
    <FieldVectors rule={rule} time={time} />
    {mode === 'guide' ? <>
      <polyline className="mechanism-line" points={guide.map(({ x, y }) => `${x},${y}`).join(' ')} />
      {guide.map((point, index) => handle(point, 'Move path point ' + (index + 1), 'point', index))}
    </> : <>
      {mode === 'flow' && <circle cx={center.x} cy={center.y} r={radius * 2.3} className="secondary-ring" />}
      {mode === 'boundary' && <circle cx={center.x} cy={center.y} r={radius + 80} className="secondary-ring" />}
      <circle cx={center.x} cy={center.y} r={radius} className="mechanism-ring" />
      <path className="center-mark" d={`M${center.x - 24} ${center.y}h48M${center.x} ${center.y - 24}v48`} />
      {handle(center, 'Move field center', 'center')}
      {handle(radiusHandle, 'Resize influence ring', 'radius')}
      <OverlayLabel x={center.x + 17} y={center.y + 28}>{mode === 'orbit' ? 'orbit center' : mode === 'boundary' ? 'repeller' : 'flow center'}</OverlayLabel>
    </>}
    {mode === 'flow' && <>
      <defs><marker id="flow-arrow" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto" viewBox="0 0 6 6"><path d="M0 0 6 3 0 6" fill="none" stroke="currentColor" /></marker></defs>
      <line x1={origin.x} y1={origin.y} x2={direction.x} y2={direction.y} className="mechanism-line" markerEnd="url(#flow-arrow)" />
      {handle(direction, 'Turn flow direction', 'direction')}
      <OverlayLabel x={origin.x} y={origin.y + 22}>flow direction</OverlayLabel>
    </>}
  </svg>;
}

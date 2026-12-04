import { useEffect, useRef } from 'react';
import P5 from 'p5';
import { drawField, HEIGHT, WIDTH } from '../logic/field';
import { MechanismOverlay } from './MechanismOverlay';
import { Icon } from './Icon';
import { GeneratedArtwork } from './GeneratedArtwork';

function P5Canvas({ title, rule, time }) {
  const host = useRef(null);
  const runtime = useRef(null);
  const values = useRef({ rule, time, title });

  useEffect(() => {
    runtime.current = new P5((p) => {
      p.setup = () => {
        p.pixelDensity(1);
        p.createCanvas(WIDTH, HEIGHT).elt.setAttribute('aria-label', values.current.title + ' generative particle field');
        p.noLoop();
      };
      p.draw = () => drawField(p, values.current.rule, values.current.time);
    }, host.current);
    return () => { runtime.current.remove(); runtime.current = null; };
  }, []);

  useEffect(() => {
    values.current = { rule, time, title };
    runtime.current?.redraw();
  }, [rule, time, title]);

  useEffect(() => {
    host.current?.querySelector('canvas')?.setAttribute('aria-label', title + ' generative particle field');
  }, [title]);

  return <div className="p5-canvas" ref={host} />;
}

export function Artwork({ title, custom, captureRef, playing, onMove, inputReplay, onInputStroke, repair, rule, toolRule, time, debugging, candidate, hasChange, comparing, onChange, expanded, onExpand }) {
  const showHandles = debugging && !comparing;
  const [red, green, blue] = rule.background;
  const light = .213 * red + .715 * green + .072 * blue > 150;
  return <div className={'artwork' + (light ? ' light-artwork' : '')} data-mode={toolRule.mode}>
    {custom ? <GeneratedArtwork title={title} code={custom.code} handles={custom.handles}
      playing={playing && !comparing} showHandles={showHandles} onMove={onMove} inputReplay={inputReplay} onInputStroke={onInputStroke} repair={repair} captureRef={captureRef} />
      : <P5Canvas title={title} rule={rule} time={time} />}
    {!custom && showHandles && <MechanismOverlay key={toolRule.mode} rule={toolRule} time={time} candidate={candidate} onChange={onChange} />}
    <div className="artwork-top">
      <div className="canvas-tag"><span className={candidate && !hasChange ? 'tag-dot ghost' : 'tag-dot'} /> {comparing ? 'ORIGINAL' : hasChange ? 'CHANGE PREVIEW' : debugging ? 'LOGIC OVERLAY' : 'ARTWORK'}</div>
      <button className="canvas-icon" title={expanded ? 'Exit canvas focus' : 'Focus canvas'} aria-label={expanded ? 'Exit canvas focus' : 'Focus canvas'} onClick={onExpand}><Icon name={expanded ? 'close' : 'expand'} size={17} /></button>
    </div>
    {showHandles && (!custom || custom.handles?.length > 0) && <div className="canvas-legend"><span className={candidate ? 'legend-symbol ghost' : 'legend-symbol'} /> {candidate ? 'Candidate rule' : 'Active rule'} <span className="legend-divider" /><span className="legend-handle" /> Drag handle</div>}
  </div>;
}

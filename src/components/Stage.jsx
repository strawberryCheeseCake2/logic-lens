import { useEffect, useMemo, useState } from 'react';
import { createP5Source } from '../logic/workspace';
import { Artwork } from './Artwork';
import { handlePoints } from './GeneratedArtwork';
import { Icon } from './Icon';

export function Stage({ title, custom, captureRef, onMove, repair, view, setView, rule, committed, toolRule, time, playing, onPlayback, onStartAnimation, debugging, candidate, hasChange, comparing, onCompare, overlayOn, onOverlay, canUndo, onUndo, onChange }) {
  const [copyStatus, setCopyStatus] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [inputMode, setInputMode] = useState('idle');
  const [strokes, setStrokes] = useState([]);
  const inputReplay = useMemo(() => ({ mode: inputMode, strokes }), [inputMode, strokes]);
  const recording = inputMode === 'record';
  const looping = inputMode === 'loop';

  function recordInput() {
    if (recording) {
      setInputMode(strokes.length ? 'loop' : 'idle');
      return;
    }
    setStrokes([]);
    setInputMode('record');
    if (!playing) onStartAnimation();
  }

  function toggleInputLoop() {
    setInputMode(looping ? 'idle' : 'loop');
    if (!looping && !playing) onStartAnimation();
  }

  const source = custom
    ? exportSketchCode(custom)
    : createP5Source(comparing ? committed : rule, title);

  useEffect(() => {
    if (!expanded) return;
    const escape = (event) => { if (event.key === 'Escape') setExpanded(false); };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [expanded]);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(source);
      setCopyStatus('Copied');
    } catch {
      setCopyStatus('Select code to copy');
    }
  }

  return <main id="artwork-stage" className={'stage' + (expanded ? ' expanded' : '')}>
    <div className="stage-header">
      <div><div className="section-kicker stage-kicker">CURRENT SKETCH</div><h1>{title}<span>.</span></h1></div>
      <div className="view-tabs" aria-label="Sketch view">
        <button aria-pressed={view === 'art'} className={view === 'art' ? 'active' : ''} onClick={() => setView('art')}><Icon name="art" size={16} /> Artwork</button>
        <button aria-pressed={view === 'code'} className={view === 'code' ? 'active' : ''} onClick={() => { setView('code'); setExpanded(false); setCopyStatus(''); }}><Icon name="code" size={17} /> p5.js</button>
      </div>
    </div>
    {view === 'art' ? <Artwork title={title} custom={custom} captureRef={captureRef} repair={repair} inputReplay={inputReplay} onInputStroke={(stroke) => setStrokes((previous) => [...previous, stroke])} onMove={onMove} playing={playing} rule={rule} toolRule={toolRule} time={time} debugging={debugging && overlayOn} candidate={candidate} hasChange={hasChange} comparing={comparing} onChange={onChange} expanded={expanded} onExpand={() => setExpanded(!expanded)} />
      : <div className="code-view"><div className="code-toolbar"><span>sketch.js {hasChange && !comparing && '· preview'}</span><button className="canvas-icon copy-button" onClick={copyCode}><Icon name="copy" size={16} /> {copyStatus || 'Copy code'}</button></div><pre tabIndex="0"><code>{source}</code></pre></div>}
    <div className="stage-toolbar">
      <div className="toolbar-group">
        <button className="icon-button playback-button" aria-label={playing ? 'Pause animation' : 'Play animation'} title={playing ? 'Pause animation' : 'Play animation'} onClick={onPlayback}><Icon name={playing ? 'pause' : 'play'} size={17} /></button>
        <span className="runtime-state">{playing ? 'Playing' : 'Paused'}</span>
      </div>
      <div className="toolbar-group actions-group">
        <button className="toolbar-button" aria-pressed={debugging && overlayOn} disabled={!debugging || view === 'code'} onClick={onOverlay}><Icon name="layers" size={16} /> Overlay</button>
        <button className="toolbar-button" aria-pressed={comparing} disabled={!hasChange} onClick={onCompare}><Icon name="compare" size={16} /> Compare</button>
        <button className="icon-button undo-button" aria-label="Undo applied change" title="Undo applied change" disabled={!canUndo} onClick={onUndo}><Icon name="undo" size={17} /></button>
      </div>
    </div>
    {custom && view === 'art' && <div className="input-toolbar" aria-label="Input recording">
      <button type="button" className="toolbar-button record-button" aria-pressed={recording} onClick={recordInput}>
        <Icon name={recording ? 'stop' : 'record'} size={16} /> {recording ? 'Stop recording' : 'Record input'}
      </button>
      <button type="button" className="toolbar-button" aria-pressed={looping} disabled={recording || !strokes.length} onClick={toggleInputLoop}>
        <Icon name={looping ? 'pause' : 'repeat'} size={16} /> {looping ? 'Pause loop' : 'Loop input'}
      </button>
      <span role="status" className="input-state">
        {recording ? 'Move or draw on the artwork.' : strokes.length > 0 ? (looping ? 'Replaying your input' : 'Input recorded') : null}
      </span>
    </div>}
  </main>;
}

export function exportSketchCode(sketch) {
  if (!sketch.handles?.length) return sketch.code;
  return 'window.logicLens ??= { points: ' + JSON.stringify(handlePoints(sketch.handles), null, 2) + ' };\n\n' + sketch.code;
}

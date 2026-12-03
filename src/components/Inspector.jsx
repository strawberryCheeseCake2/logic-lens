import { Icon } from './Icon';
import { tools } from '../logic/workspace';

export function Inspector({ debugging, tool, committed, hasChange, comparing, onSelect, onCommit, onDiscard, pending }) {
  return <aside className="inspector" aria-label="Logic inspector">
    <div className="inspector-head">
      <div className="section-kicker"><Icon name="layers" size={16} /> LOGIC INSPECTOR</div>
      <h2>What shapes the flow?</h2>
      <p>Choose a rule to reveal and edit it on the artwork.</p>
    </div>
    {debugging ? <>
      <div className="tool-list" aria-label="Logic tools">
        {tools.map((item) => <button key={item.id} className={'tool-card' + (tool.id === item.id ? ' active' : '')} aria-pressed={tool.id === item.id} onClick={() => onSelect(item.id)}>
          <span className="tool-icon"><Icon name={item.icon} size={19} /></span>
          <span className="tool-text"><span className="tool-name">{item.name}</span><span className="tool-summary">{item.summary}</span></span>
          {committed.mode === item.id && <span className="tool-current" title="Current rule" aria-label="Current rule" />}
        </button>)}
      </div>
      <section className="tool-detail" aria-label={tool.name + ' details'}>
        <div className="tool-detail-heading"><span className="detail-style">{committed.mode === tool.id ? 'Parametric' : 'Structural'}</span><span className="detail-state" aria-live="polite">{comparing ? 'Original' : hasChange ? 'Preview' : committed.mode === tool.id ? 'Current rule' : 'Candidate'}</span></div>
        <p>{tool.detail}</p>
        <div className="gesture-tip"><Icon name={tool.id === 'guide' ? 'pencil' : 'logo'} size={16} /><span>{tool.gesture}</span></div>
        <p className="scope-note">{tool.scope}</p>
      </section>
      <div className="inspector-actions">
        <button className="button button-lime full-width" disabled={!!pending || !hasChange} onClick={onCommit}><Icon name="check" size={17} /> Apply change</button>
        <button className="text-button" disabled={!!pending || !hasChange} onClick={onDiscard}>Discard preview</button>
      </div>
    </> : <div className="inspector-empty"><Icon name="logo" size={26} /><p>Enter debug mode to reveal the rules that steer this sketch.</p></div>}
  </aside>;
}

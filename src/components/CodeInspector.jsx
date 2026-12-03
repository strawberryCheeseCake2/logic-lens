import { Icon } from './Icon';

export function CodeInspector({ plan, proposalIndex, onSelect, active, comparing, pending, onPreview, onCommit, onDiscard, handles }) {
  return <aside className="inspector" aria-label="Logic inspector">
    <div className="inspector-head">
      <div className="section-kicker"><Icon name="layers" size={16} /> LOGIC INSPECTOR</div>
      <h2>Sketch logic</h2>
      <p>{plan?.analysis ?? (active ? 'Preview your edit before applying it.' : 'Describe a change to reveal editing options for this sketch.')}</p>
    </div>
    {plan && <div className="tool-list" aria-label="AI revision candidates">
      {plan.proposals.map((proposal, index) => <button key={index} type="button" className={'tool-card' + (proposalIndex === index ? ' active' : '')}
          aria-pressed={proposalIndex === index} onClick={() => onSelect(index)} disabled={!!pending}>
        <span className="tool-icon"><Icon name="spark" size={17} /></span>
        <span className="tool-text"><span className="tool-name">{proposal.title}</span></span>
      </button>)}
    </div>}
    {(plan || active) && <section className="tool-detail code-proposal">
      <div className="tool-detail-heading">
        <span className="detail-style">{plan ? 'AI suggestion' : 'Direct edit'}</span>
        <span className="detail-state">{comparing ? 'Original' : active ? 'Preview' : 'Candidate'}</span>
      </div>
      {plan && <p>{plan.proposals[proposalIndex].explanation}</p>}
      {handles > 0 && <p className="gesture-tip"><Icon name="logo" size={16} /> Drag a handle directly on the sketch.</p>}
      <div className="inspector-actions">
        {active ? <>
          <button className="button button-lime full-width" disabled={!!pending} onClick={onCommit}><Icon name="check" size={17} /> Apply change</button>
          <button className="text-button" disabled={!!pending} onClick={onDiscard}>Discard preview</button>
        </> : <button className="button button-outline full-width" disabled={!!pending} onClick={onPreview}><Icon name="spark" size={16} /> Preview suggestion</button>}
      </div>
    </section>}
  </aside>;
}

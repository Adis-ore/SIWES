import { Icon } from './Icons.jsx'

const STATE_TEXT = {
  waiting: 'Waiting',
  preparing: 'Preparing…',
  uploading: 'Uploading…',
  done: 'Uploaded',
  failed: 'Failed',
}

export function SubmitPanel({ sub, onRetry, onSkipFailed }) {
  const list = sub.list || []
  const done = list.filter((x) => sub.fileStatus[x.meta.id]?.state === 'done').length

  return (
    <div className="submit-panel" aria-live="polite">
      {sub.phase === 'uploading' && (
        <p className="status-line">
          <span className="spinner" aria-hidden="true" /> Uploading photos ({done} of {list.length}). Please keep this page open.
        </p>
      )}
      {sub.phase === 'sending' && (
        <p className="status-line">
          <span className="spinner" aria-hidden="true" /> Saving your answers…
        </p>
      )}
      {sub.textSaved && (
        <p className="status-line saved-line">
          <Icon name="check" size={16} strokeWidth={2.5} /> Your answers are saved.
        </p>
      )}
      {sub.phase === 'finishing' && (
        <p className="status-line">
          <span className="spinner" aria-hidden="true" /> Finishing up…
        </p>
      )}

      {list.length > 0 && (
        <>
          <div className="bar overall" aria-hidden="true">
            <span style={{ width: `${list.length ? (done / list.length) * 100 : 0}%` }} />
          </div>
          <ul className="upload-list">
            {list.map(({ meta, filename }) => {
              const st = sub.fileStatus[meta.id] || { state: 'waiting' }
              return (
                <li key={meta.id} className={`upload-item ${st.state}`}>
                  <div className="upload-row">
                    <span className="upload-name">{meta.name}</span>
                    <span className="upload-state">
                      {STATE_TEXT[st.state]}
                      {st.state === 'uploading' && st.attempt > 1 ? ` (retry ${st.attempt - 1} of 3)` : ''}
                    </span>
                  </div>
                  <div className={`bar${st.state === 'uploading' ? ' indeterminate' : ''}`} role="progressbar" aria-label={`${filename} upload`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={st.state === 'done' ? 100 : 0}>
                    <span />
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}

      {sub.phase === 'files-failed' && (
        <div className="notice warn">
          <p>
            <strong>Some photos didn't upload:</strong> {sub.failed.join(', ')}.
          </p>
          <p>Your answers are already saved. You can try those photos again, or finish now and send them later on WhatsApp.</p>
          <div className="row-btns">
            <button type="button" className="btn primary" onClick={onRetry}>
              Try these again
            </button>
            <button type="button" className="btn secondary" onClick={onSkipFailed}>
              Finish without them
            </button>
          </div>
        </div>
      )}

      {sub.phase === 'error' && (
        <div className="notice warn">
          <p>
            <strong>No problem, your answers are saved. Tap Retry.</strong>
          </p>
          <p className="hint">{sub.message}</p>
          <button type="button" className="btn primary" onClick={onRetry}>
            Retry
          </button>
        </div>
      )}
    </div>
  )
}

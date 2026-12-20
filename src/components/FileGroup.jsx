import { useRef } from 'react'
import { activityOptions, hintOf, needsFigureInfo, showsCaption } from '../config/form.js'
import { extOf, formatBytes, isDocMime } from '../lib/files.js'
import { useForm } from './FormContext.js'
import { Icon } from './Icons.jsx'

const GROUP_ICONS = { logbook: 'book', equipment: 'camera', organogram: 'layers', sketch: 'edit', self: 'user', template: 'slides' }

/**
 * Uploader + thumbnails for one photo group.
 * `refKey` limits it to files linked to one project (inline sketch uploads in the Projects step).
 */
export function FileGroup({ group, label, hint, refKey, children }) {
  const { answers, report, files, thumbs, addFiles, removeFile, updateFile, notices, processing, photoErrors, totalLimit } = useForm()
  const inputRef = useRef(null)
  const mine = files.filter((f) => f.group === group.key && (refKey === undefined || f.ref === refKey))
  const noticeKey = refKey ? `${group.key}:${refKey}` : group.key
  const busy = processing[noticeKey] || 0
  const figure = needsFigureInfo(group, report)
  const withCaption = showsCaption(group, report)
  const options = figure && !refKey ? activityOptions(answers) : null
  const groupMax = group.max || (group.multiple ? Infinity : 1)
  const full = group.multiple && mine.length >= groupMax
  const hintText = hint ?? hintOf(group, report)
  const groupError = photoErrors[`group:${group.key}`]
  const inputId = `file-${noticeKey}`

  function onPick(e) {
    if (e.target.files?.length) addFiles(group.key, e.target.files, refKey ? { ref: refKey, activity: `project:${refKey}` } : undefined)
    e.target.value = '' // allow picking the same file again
  }

  return (
    <section className={`file-group${groupError ? ' has-error' : ''}`} aria-labelledby={`${inputId}-label`}>
      <div className="fg-head">
        <span className="fg-icon">
          <Icon name={GROUP_ICONS[group.key] || 'image'} size={20} />
        </span>
        <div className="fg-title">
          <h3 id={`${inputId}-label`}>
            {label ?? group.label} {group.optional && <span className="tag">optional</span>}
          </h3>
          {hintText && <p className="hint">{hintText}</p>}
        </div>
        {mine.length > 0 && <span className="count-chip">{mine.length}</span>}
      </div>
      {children}

      {mine.length > 0 && (
        <ul className={withCaption ? 'file-list' : 'thumb-grid'}>
          {mine.map((f) => (
            <li key={f.id} className="file-item">
              <div className="thumb">
                {isDocMime(f.mime) ? (
                  <span className="doc">{extOf(f.name).toUpperCase() || 'FILE'}</span>
                ) : (
                  <img src={thumbs[f.id]} alt="" loading="lazy" decoding="async" />
                )}
                <button type="button" className="remove" onClick={() => removeFile(f.id)} aria-label={`Remove ${f.name}`}>
                  <Icon name="x" size={16} strokeWidth={2.5} />
                </button>
              </div>
              {withCaption ? (
                <div className="file-meta">
                  <label className="small-label" htmlFor={`caption-${f.id}`}>
                    Caption{figure ? <span className="req"> (required)</span> : ' (optional)'}
                  </label>
                  <input
                    id={`caption-${f.id}`}
                    type="text"
                    maxLength={200}
                    value={f.caption || ''}
                    placeholder="e.g. Testing a 3-phase motor"
                    onChange={(e) => updateFile(f.id, { caption: e.target.value })}
                    aria-invalid={photoErrors[`caption:${f.id}`] ? true : undefined}
                  />
                  {photoErrors[`caption:${f.id}`] && <p className="error">{photoErrors[`caption:${f.id}`]}</p>}
                  {options && (
                    <>
                      <label className="small-label" htmlFor={`activity-${f.id}`}>
                        Which activity or project is this? <span className="req">(required)</span>
                      </label>
                      <select
                        id={`activity-${f.id}`}
                        value={f.activity || ''}
                        onChange={(e) => updateFile(f.id, { activity: e.target.value })}
                        aria-invalid={photoErrors[`activity:${f.id}`] ? true : undefined}
                      >
                        <option value="">Choose…</option>
                        {options.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                      {photoErrors[`activity:${f.id}`] && <p className="error">{photoErrors[`activity:${f.id}`]}</p>}
                    </>
                  )}
                  <p className="file-name">
                    {f.name} · {formatBytes(f.size)}
                  </p>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {busy > 0 && (
        <p className="processing" role="status">
          <span className="spinner" aria-hidden="true" /> Preparing {busy} {busy === 1 ? 'photo' : 'photos'}…
        </p>
      )}

      {(notices[noticeKey] || []).map((msg, i) => (
        <p key={i} className="error">
          {msg}
        </p>
      ))}
      {groupError && <p className="error">{groupError}</p>}

      {!full && (
        <>
          <input
            ref={inputRef}
            id={inputId}
            className="file-input"
            type="file"
            accept={group.accept || 'image/*'}
            multiple={group.multiple}
            onChange={onPick}
            disabled={files.length >= totalLimit}
          />
          {mine.length === 0 ? (
            <label htmlFor={inputId} className={`dropzone${files.length >= totalLimit ? ' disabled' : ''}`}>
              <span className="dz-icon">
                <Icon name={group.allowDocs ? 'plus' : 'camera'} size={24} />
              </span>
              <span className="dz-title">{group.multiple ? 'Tap to add photos' : 'Tap to choose a photo'}</span>
              <span className="dz-sub">{group.allowDocs ? 'Photo, PDF or PowerPoint' : 'Camera or gallery'} · up to 10 MB each</span>
            </label>
          ) : (
            <label htmlFor={inputId} className={`btn secondary upload${files.length >= totalLimit ? ' disabled' : ''}`}>
              <Icon name={group.multiple ? 'plus' : 'refresh'} size={18} />
              {group.multiple ? 'Add more' : 'Replace photo'}
            </label>
          )}
        </>
      )}
    </section>
  )
}

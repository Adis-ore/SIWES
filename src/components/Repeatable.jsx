import { useState } from 'react'
import { GROUP_BY_KEY, isVisible } from '../config/form.js'
import { Field } from './Field.jsx'
import { FileGroup } from './FileGroup.jsx'
import { useForm } from './FormContext.js'
import { Icon } from './Icons.jsx'

const hasContent = (item) => Object.entries(item).some(([k, v]) => k !== '_key' && String(v).trim())

function Item({ spec, item, index, canRemove }) {
  const { report, setRepeatField, removeRepeat } = useForm()
  const [confirming, setConfirming] = useState(false)

  function onRemove() {
    if (hasContent(item) && !confirming) return setConfirming(true)
    removeRepeat(spec.name, index)
  }

  return (
    <fieldset className="card">
      <div className="card-head">
        <legend className="card-title">
          <span className="num">{index + 1}</span>
          {spec.itemTitle} {index + 1}
        </legend>
        {canRemove && !confirming && (
          <button type="button" className="icon-btn danger" onClick={onRemove} aria-label={`Remove ${spec.itemTitle.toLowerCase()} ${index + 1}`}>
            <Icon name="x" size={18} />
          </button>
        )}
      </div>
      {confirming && (
        <div className="confirm" role="group" aria-label="Confirm remove">
          <p>Remove {spec.itemTitle.toLowerCase()} {index + 1} and what you typed in it?</p>
          <div className="row-btns">
            <button type="button" className="btn danger small" onClick={onRemove}>
              Yes, remove
            </button>
            <button type="button" className="btn secondary small" onClick={() => setConfirming(false)}>
              Keep it
            </button>
          </div>
        </div>
      )}
      {spec.fields
        .filter((f) => isVisible(f, report))
        .map((f) =>
          f.kind === 'upload' ? (
            <FileGroup key={`upload-${f.group}`} group={GROUP_BY_KEY[f.group]} label={f.label} hint={f.hint} refKey={item._key} />
          ) : (
            <Field
              key={f.name}
              field={f}
              report={report}
              idPrefix={`${spec.name}-${index}-`}
              value={item[f.name]}
              onChange={(v) => setRepeatField(spec.name, index, f.name, v)}
            />
          ),
        )}
    </fieldset>
  )
}

export function Repeatable({ spec }) {
  const { answers, addRepeat } = useForm()
  const items = answers[spec.name]
  return (
    <div className="repeat">
      {items.map((item, i) => (
        <Item key={item._key} spec={spec} item={item} index={i} canRemove={items.length > 1 || hasContent(item)} />
      ))}
      {items.length < spec.max ? (
        <button type="button" className="btn ghost add" onClick={() => addRepeat(spec.name)}>
          <Icon name="plus" size={18} /> {spec.addLabel}
        </button>
      ) : (
        <p className="hint">That's the maximum of {spec.max}.</p>
      )}
    </div>
  )
}

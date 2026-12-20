import { hintOf, labelOf } from '../config/form.js'
import { Icon } from './Icons.jsx'

export function Field({ field, value = '', onChange, error, idPrefix = '', report = false, min }) {
  const id = idPrefix + field.name
  const label = labelOf(field, report)
  const hint = hintOf(field, report)
  const hintId = `${id}-hint`
  const errId = `${id}-err`
  const describedBy = [hint && hintId, error && errId].filter(Boolean).join(' ') || undefined
  const errorEl = error ? (
    <p className="error" id={errId}>
      {error}
    </p>
  ) : null

  if (field.type === 'checkbox') {
    return (
      <div className={`field${error ? ' has-error' : ''}`}>
        <label className={`check${value === 'Yes' ? ' on' : ''}`} htmlFor={id}>
          <input
            id={id}
            type="checkbox"
            checked={value === 'Yes'}
            onChange={(e) => onChange(e.target.checked ? 'Yes' : '')}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
          />
          <span>{label}</span>
        </label>
        {hint && <p className="hint" id={hintId}>{hint}</p>}
        {errorEl}
      </div>
    )
  }

  if (field.type === 'choice') {
    return (
      <fieldset className={`field choice${error ? ' has-error' : ''}`} aria-describedby={describedBy} id={id} tabIndex={-1}>
        <legend>
          {label}
          {field.required && <span className="req"> (required)</span>}
        </legend>
        {hint && <p className="hint" id={hintId}>{hint}</p>}
        <div className="choices">
          {field.options.map((opt) => {
            const d = field.optionDetails?.[opt]
            return (
              <label key={opt} className={`choice-opt${value === opt ? ' on' : ''}`}>
                <input type="radio" name={id} value={opt} checked={value === opt} onChange={() => onChange(opt)} />
                {d?.icon && (
                  <span className="choice-icon">
                    <Icon name={d.icon} size={22} />
                  </span>
                )}
                <span className="choice-text">
                  <span className="choice-title">{opt}</span>
                  {d?.desc && <span className="choice-desc">{d.desc}</span>}
                </span>
                <span className="choice-dot" aria-hidden="true">
                  <Icon name="check" size={14} strokeWidth={3} />
                </span>
              </label>
            )
          })}
        </div>
        {errorEl}
      </fieldset>
    )
  }

  const common = {
    id,
    name: id,
    value,
    onChange: (e) => onChange(e.target.value),
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy,
    'aria-required': field.required || undefined,
    placeholder: field.placeholder,
  }
  let control
  if (field.type === 'matric') {
    const digitsOnly = /^\d{1,4}$/.test(value)
    control = (
      <>
        <div className="prefixed">
          <span className="prefix" aria-hidden="true">
            {field.prefix}
          </span>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            maxLength={4}
            {...common}
            aria-label={`${label}, after ${field.prefix}`}
            placeholder="016"
            onBlur={() => /^\d{1,2}$/.test(value) && onChange(value.padStart(3, '0'))}
          />
        </div>
        {digitsOnly && !error && (
          <p className="preview">
            Saved as <strong>{field.prefix + value.padStart(3, '0')}</strong>
          </p>
        )}
      </>
    )
  } else if (field.type === 'textarea') control = <textarea rows={field.rows || 3} maxLength={4000} {...common} />
  else if (field.type === 'select')
    control = (
      <select {...common}>
        <option value="">Choose…</option>
        {field.options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    )
  else
    control = (
      <input
        type={field.type || 'text'}
        autoComplete={field.autoComplete || 'off'}
        inputMode={field.inputMode}
        maxLength={field.type === 'date' ? undefined : 300}
        min={field.type === 'date' ? min || field.min : undefined}
        max={field.type === 'date' ? field.max : undefined}
        required={field.type === 'date' && field.required ? true : undefined}
        {...common}
      />
    )

  const preview = !error && field.preview ? field.preview(value) : null
  return (
    <div className={`field${field.half ? ' half' : ''}${error ? ' has-error' : ''}`}>
      <label htmlFor={id}>
        {label}
        {field.required && <span className="req"> (required)</span>}
      </label>
      {hint && <p className="hint" id={hintId}>{hint}</p>}
      {control}
      {preview && <p className="preview">{preview}</p>}
      {errorEl}
    </div>
  )
}

import { GROUP_BY_KEY, PHOTO_GROUPS, SIWES_MAX, SIWES_MIN, STEPS, isVisible } from '../config/form.js'
import { checkDuration, suggestEnd } from '../lib/duration.js'
import { Field } from './Field.jsx'
import { FileGroup } from './FileGroup.jsx'
import { useForm } from './FormContext.js'
import { Repeatable } from './Repeatable.jsx'
import { Icon } from './Icons.jsx'

export function StepFields({ step }) {
  const { answers, report, errors, setField } = useForm()
  return (step.items || [])
    .filter((item) => isVisible(item, report))
    .map((item, i) => {
      if (item.kind === 'heading')
        return (
          <div key={`h${i}`} className="subheading">
            <h2>{item.label}</h2>
            {item.hint && <p className="hint">{item.hint}</p>}
          </div>
        )
      if (item.kind === 'fixed')
        return (
          <div key={`f${i}`} className="fixed-line">
            <Icon name="building" size={18} />
            <div>
              <span className="fixed-label">{item.label}</span>
              <span>{item.text}</span>
            </div>
          </div>
        )
      if (item.kind === 'duration') return <DurationField key="duration" item={item} />
      if (item.kind === 'dateCheck') return <DateCheck key="dateCheck" item={item} />
      if (item.kind === 'repeat') return <Repeatable key={item.name} spec={item} />
      if (item.kind === 'upload') return <FileGroup key={`upload-${item.group}`} group={GROUP_BY_KEY[item.group]} label={item.label} hint={item.hint} />
      const from = item.minFrom && answers[item.minFrom]
      const dynamicMin = from && from >= (item.min || '') && from <= (item.max || '9999') ? from : undefined
      const suggested = item.name === 'endDate' && answers.endDate && answers.endDate === suggestEnd(answers, SIWES_MIN, SIWES_MAX)
      const field = suggested ? { ...item, hint: 'Suggested from your start date and duration. You can change it.' } : item
      return <Field key={item.name} field={field} report={report} min={dynamicMin} value={answers[item.name]} error={errors[item.name]} onChange={(v) => setField(item.name, v)} />
    })
}

function DurationField({ item }) {
  const { answers, errors, setField } = useForm()
  const error = errors.durationValue || errors.durationUnit
  const max = answers.durationUnit === 'months' ? 3 : 13
  return (
    <div className={`field${error ? ' has-error' : ''}`}>
      <label htmlFor="durationValue">
        {item.label}
        {item.required && <span className="req"> (required)</span>}
      </label>
      {item.hint && (
        <p className="hint" id="duration-hint">
          {item.hint}
        </p>
      )}
      <div className="duration-row">
        <input
          id="durationValue"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={2}
          placeholder={`1–${max}`}
          value={answers.durationValue}
          onChange={(e) => setField('durationValue', e.target.value.replace(/\s/g, ''))}
          aria-invalid={errors.durationValue ? true : undefined}
          aria-describedby="duration-hint"
        />
        <select
          id="durationUnit"
          aria-label="Unit"
          value={answers.durationUnit}
          onChange={(e) => setField('durationUnit', e.target.value)}
          aria-invalid={errors.durationUnit ? true : undefined}
        >
          <option value="weeks">weeks</option>
          <option value="months">months</option>
        </select>
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  )
}

function DateCheck({ item }) {
  const { answers, errors, setField } = useForm()
  const check = checkDuration(answers)
  if (!check || answers.endDate < answers.startDate) return null
  if (!check.mismatch)
    return (
      <p className="date-ok">
        <Icon name="check" size={16} strokeWidth={2.5} /> Dates match your duration ({check.days} days).
      </p>
    )
  return (
    <div className={`date-warn${errors.datesConfirmed ? ' has-error' : ''}`} role="status">
      <p>{check.message}</p>
      <label className={`check${answers.datesConfirmed === 'Yes' ? ' on' : ''}`} htmlFor="datesConfirmed">
        <input
          id="datesConfirmed"
          type="checkbox"
          checked={answers.datesConfirmed === 'Yes'}
          onChange={(e) => setField('datesConfirmed', e.target.checked ? 'Yes' : '')}
        />
        <span>{item.label}</span>
      </label>
      {errors.datesConfirmed && <p className="error">{errors.datesConfirmed}</p>}
    </div>
  )
}

const logbookField = STEPS.find((s) => s.id === 'photos').items[0]

export function PhotosStep() {
  const { answers, report, files, totalLimit, photoErrors, setField, notices } = useForm()
  return (
    <>
      <p className="counter" aria-live="polite">
        {files.length} of {totalLimit} files used · each up to 10 MB
      </p>
      {(notices._restore || []).map((m, i) => (
        <p key={i} className="notice warn">
          {m}
        </p>
      ))}
      {PHOTO_GROUPS.filter((g) => isVisible(g, report)).map((g) => (
        <FileGroup key={g.key} group={g}>
          {g.key === 'logbook' && report && <p className="notice">Your report must match your logbook.</p>}
          {g.key === 'logbook' && report && files.some((f) => f.group === 'logbook') && (
            <Field field={logbookField} value={answers.logbookComplete} error={photoErrors.logbookComplete} onChange={(v) => setField('logbookComplete', v)} />
          )}
        </FileGroup>
      ))}
    </>
  )
}

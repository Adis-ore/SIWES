import { GROUP_BY_KEY, PHOTO_GROUPS, STEPS, isVisible } from '../config/form.js'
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
      if (item.kind === 'repeat') return <Repeatable key={item.name} spec={item} />
      if (item.kind === 'upload') return <FileGroup key={`upload-${item.group}`} group={GROUP_BY_KEY[item.group]} label={item.label} hint={item.hint} />
      const from = item.minFrom && answers[item.minFrom]
      const dynamicMin = from && from >= (item.min || '') && from <= (item.max || '9999') ? from : undefined
      return <Field key={item.name} field={item} report={report} min={dynamicMin} value={answers[item.name]} error={errors[item.name]} onChange={(v) => setField(item.name, v)} />
    })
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

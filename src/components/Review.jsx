import { DEGREE_BY_DEPARTMENT, GROUP_BY_KEY, PHOTO_GROUPS, activityLabel, fullMatric, normalizeNigerianPhone, isVisible, labelOf, showsCaption } from '../config/form.js'
import { isDocMime } from '../lib/files.js'
import { checkDuration } from '../lib/duration.js'
import { useForm } from './FormContext.js'
import { Icon, STEP_ICONS } from './Icons.jsx'

function formatValue(field, value) {
  const v = String(value ?? '').trim()
  if (!v) return null
  if (field.type === 'date') {
    const [y, m, d] = v.split('-').map(Number)
    return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  }
  return v
}

function Row({ label, value }) {
  return (
    <div className="review-row">
      <dt>{label}</dt>
      <dd>{value ?? <span className="empty">Not answered</span>}</dd>
    </div>
  )
}

function StepSummary({ step, report, answers }) {
  return (step.items || [])
    .filter((item) => isVisible(item, report) && item.kind !== 'heading' && item.kind !== 'upload')
    .map((item, idx) => {
      if (item.kind === 'duration')
        return <Row key="duration" label={item.label} value={answers.durationValue ? `${answers.durationValue} ${answers.durationUnit}` : null} />
      if (item.kind === 'dateCheck') {
        const check = checkDuration(answers)
        if (!check) return null
        return (
          <Row
            key="dateCheck"
            label="Days between start and end"
            value={`${check.days} days${check.mismatch ? ` (doesn't match ${answers.durationValue} ${answers.durationUnit}; you confirmed the dates are correct)` : ''}`}
          />
        )
      }
      if (item.kind === 'fixed') return <Row key={`fixed${idx}`} label="Faculty, institution, level, session" value={item.text} />
      if (item.name === 'department')
        return [
          <Row key="department" label={item.label} value={answers.department || null} />,
          <Row key="degree" label="Degree" value={DEGREE_BY_DEPARTMENT[answers.department] || null} />,
        ]
      if (item.name === 'whatsapp') return <Row key="whatsapp" label={item.label} value={normalizeNigerianPhone(answers.whatsapp) || answers.whatsapp || null} />
      if (item.name === 'email') return <Row key="email" label={item.label} value={answers.email.trim().toLowerCase() || null} />
      if (item.type === 'matric') return <Row key={item.name} label={item.label} value={fullMatric(answers.matric) || null} />
      if (item.kind === 'repeat') {
        const filled = answers[item.name].filter((it) => Object.entries(it).some(([k, v]) => k !== '_key' && String(v).trim()))
        if (!filled.length) return <Row key={item.name} label={`${item.itemTitle}s`} value={null} />
        return filled.map((it, i) => (
          <div key={it._key} className="review-sub">
            <h4>
              {item.itemTitle} {i + 1}
            </h4>
            {item.fields
              .filter((f) => f.name && isVisible(f, report))
              .map((f) => (
                <Row key={f.name} label={labelOf(f, report)} value={formatValue(f, it[f.name])} />
              ))}
          </div>
        ))
      }
      const val = item.type === 'checkbox' ? (answers[item.name] === 'Yes' ? 'Yes' : 'No') : formatValue(item, answers[item.name])
      return <Row key={item.name} label={labelOf(item, report)} value={val} />
    })
}

export function Review({ steps, onEdit }) {
  const { answers, report, files, thumbs } = useForm()
  return (
    <div className="review">
      {steps.map((step, index) => {
        if (step.kind === 'review') return null
        return (
          <section key={step.id} className="review-card">
            <div className="review-head">
              <span className="review-icon">
                <Icon name={STEP_ICONS[step.id]} size={18} />
              </span>
              <h2>{step.title}</h2>
              <button type="button" className="edit-btn" onClick={() => onEdit(index)} aria-label={`Edit ${step.title}`}>
                <Icon name="edit" size={15} /> Edit
              </button>
            </div>
            {step.kind === 'photos' ? (
              <dl>
                {PHOTO_GROUPS.filter((g) => isVisible(g, report)).map((g) => {
                  const mine = files.filter((f) => f.group === g.key)
                  return (
                    <div key={g.key} className="review-row">
                      <dt>{g.label}</dt>
                      <dd>
                        {mine.length ? (
                          <>
                            {mine.length} {mine.length === 1 ? 'file' : 'files'}
                            <ul className="mini-thumbs">
                              {mine.map((f) => (
                                <li key={f.id}>
                                  {isDocMime(f.mime) ? <span className="doc">DOC</span> : <img src={thumbs[f.id]} alt="" loading="lazy" />}
                                  {showsCaption(GROUP_BY_KEY[f.group], report) && (f.caption || f.activity) && (
                                    <span className="mini-cap">
                                      {f.caption}
                                      {report && f.activity ? ` (${activityLabel(answers, f.activity)})` : ''}
                                    </span>
                                  )}
                                </li>
                              ))}
                            </ul>
                          </>
                        ) : (
                          <span className="empty">None</span>
                        )}
                      </dd>
                    </div>
                  )
                })}
              </dl>
            ) : (
              <dl>
                <StepSummary step={step} report={report} answers={answers} />
              </dl>
            )}
          </section>
        )
      })}
    </div>
  )
}

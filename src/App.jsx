import { useEffect, useMemo, useRef, useState } from 'react'
import {
  GROUP_BY_KEY,
  MAX_FILE_BYTES,
  SIWES_MAX,
  SIWES_MIN,
  activityLabel,
  cleanAnswers,
  isReportMode,
  maxFiles,
  newItem,
  normalizeAnswers,
  visibleSteps,
} from './config/form.js'
import { postJson, withRetry } from './lib/api.js'
import { suggestEnd } from './lib/duration.js'
import { assignNames, isDocMime, makeSubmissionId, mimeFromName, uid } from './lib/files.js'
import { blobToBase64, compressImage } from './lib/image.js'
import * as store from './lib/storage.js'
import { validatePhotos, validateStep } from './lib/validate.js'
import { FormContext } from './components/FormContext.js'
import { Review } from './components/Review.jsx'
import { PhotosStep, StepFields } from './components/Steps.jsx'
import { SubmitPanel } from './components/SubmitPanel.jsx'
import { Intro, SavedIndicator, StartOver, Success } from './components/Screens.jsx'
import { Icon, STEP_ICONS } from './components/Icons.jsx'

const DATE_INPUTS = ['startDate', 'endDate', 'durationValue', 'durationUnit']
const EMPTY_SUBMISSION = { id: null, uploaded: {} }
const fileMeta = ({ id, group, ref, name, mime, size, caption, activity }) => ({ id, group, ref, name, mime, size, caption, activity })

export default function App() {
  const [draft] = useState(() => store.loadDraft())
  const [lastSubmission] = useState(() => store.loadLastSubmission())
  const [answers, setAnswers] = useState(() => normalizeAnswers(draft?.answers))
  const [stepId, setStepId] = useState(() => draft?.stepId || 'basics')
  const [view, setView] = useState(() => (draft?.started ? 'form' : 'intro'))
  const [submission, setSubmission] = useState(() => draft?.submission || EMPTY_SUBMISSION)
  const [consent, setConsent] = useState(false)
  const [files, setFiles] = useState([])
  const [thumbs, setThumbs] = useState({})
  const [filesReady, setFilesReady] = useState(() => !draft?.files?.length)
  const [showWelcome, setShowWelcome] = useState(() => !!draft?.started)
  const [errors, setErrors] = useState({})
  const [photoErrors, setPhotoErrors] = useState({})
  const [notices, setNotices] = useState({})
  const [processing, setProcessing] = useState({})
  const [saved, setSaved] = useState(null)
  const [sub, setSub] = useState({ phase: 'idle', fileStatus: {}, list: [], failed: [] })
  const [result, setResult] = useState(null)
  const [honeypot, setHoneypot] = useState('')
  const [reviewError, setReviewError] = useState(null)

  const blobs = useRef(new Map())
  const filesRef = useRef(files)
  filesRef.current = files
  const headingRef = useRef(null)
  const firstRender = useRef(true)

  const report = isReportMode(answers)
  const steps = useMemo(() => visibleSteps(report), [report])
  const stepIndex = Math.max(0, steps.findIndex((s) => s.id === stepId))
  const step = steps[stepIndex]
  const totalLimit = maxFiles(report)
  const submitting = sub.phase === 'uploading' || sub.phase === 'sending' || sub.phase === 'finishing'

  // ---- Restore photos from IndexedDB ----
  useEffect(() => {
    const metas = draft?.files || []
    if (!metas.length) return
    let cancelled = false
    ;(async () => {
      const found = []
      const missing = []
      const urls = {}
      for (const m of metas) {
        try {
          const blob = await store.getFile(m.id)
          if (blob) {
            blobs.current.set(m.id, blob)
            if (!isDocMime(m.mime)) urls[m.id] = URL.createObjectURL(blob)
            found.push(m)
          } else missing.push(m)
        } catch {
          missing.push(m)
        }
      }
      if (cancelled) return
      setFiles(found)
      setThumbs(urls)
      if (missing.length)
        setNotices({ _restore: [`${missing.length} ${missing.length === 1 ? 'file' : 'files'} could not be restored on this phone (${missing.map((m) => m.name).join(', ')}). Please add ${missing.length === 1 ? 'it' : 'them'} again.`] })
      setFilesReady(true)
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- Autosave (debounced 500 ms) ----
  useEffect(() => {
    if (view !== 'form' || !filesReady) return
    const t = setTimeout(() => {
      const ok = store.saveDraft({ v: 2, started: true, answers, stepId, submission, files: files.map(fileMeta), savedAt: Date.now() })
      setSaved({ ok, at: Date.now() })
    }, 500)
    return () => clearTimeout(t)
  }, [answers, stepId, submission, files, view, filesReady])

  // ---- Warn before closing only while a submission is in progress ----
  useEffect(() => {
    if (!submitting) return
    const handler = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [submitting])

  // ---- Move focus to the step heading on step change ----
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    window.scrollTo(0, 0)
    headingRef.current?.focus({ preventScroll: true })
  }, [stepId, view])

  // ---- Answer handlers ----
  const setField = (name, value) => {
    setAnswers((a) => {
      const next = { ...a, [name]: value }
      if (DATE_INPUTS.includes(name)) {
        next.datesConfirmed = '' // dates or duration changed: ask again if they still don't match
        // Suggest the end date, unless the student already picked a different one.
        if (name !== 'endDate' && (!a.endDate || a.endDate === suggestEnd(a, SIWES_MIN, SIWES_MAX))) {
          const suggestion = suggestEnd(next, SIWES_MIN, SIWES_MAX)
          if (suggestion) next.endDate = suggestion
        }
      }
      return next
    })
    // The end date may have been filled in for them, and any mismatch must be re-checked.
    if (DATE_INPUTS.includes(name)) setErrors(({ endDate, datesConfirmed, ...rest }) => rest)
    if (errors[name]) setErrors(({ [name]: _, ...rest }) => rest)
    if (photoErrors[name]) setPhotoErrors(({ [name]: _, ...rest }) => rest)
  }
  const setRepeatField = (name, index, field, value) =>
    setAnswers((a) => ({ ...a, [name]: a[name].map((it, i) => (i === index ? { ...it, [field]: value } : it)) }))
  const addRepeat = (name) => setAnswers((a) => ({ ...a, [name]: [...a[name], newItem(name)] }))
  const removeRepeat = (name, index) => {
    const removed = answers[name][index]
    setAnswers((a) => {
      const next = a[name].filter((_, i) => i !== index)
      return { ...a, [name]: next.length ? next : [newItem(name)] }
    })
    // Drop sketches attached to a removed project, and unlink photos tagged with it.
    if (removed) {
      filesRef.current.filter((f) => f.ref === removed._key).forEach((f) => removeFile(f.id))
      const tag = `${name === 'projects' ? 'project' : 'unit'}:${removed._key}`
      setFiles((fs) => fs.map((f) => (f.activity === tag ? { ...f, activity: '' } : f)))
    }
  }

  // ---- File handlers ----
  async function addFiles(groupKey, fileList, extra = {}) {
    const group = GROUP_BY_KEY[groupKey]
    const noticeKey = extra.ref ? `${groupKey}:${extra.ref}` : groupKey
    const messages = []
    let incoming = Array.from(fileList)
    if (!group.multiple) incoming = incoming.slice(0, 1)

    const inGroup = filesRef.current.filter((f) => f.group === groupKey && (!extra.ref || f.ref === extra.ref))
    const replacing = !group.multiple ? inGroup : []
    let room = totalLimit - filesRef.current.length + replacing.length
    let groupRoom = (group.max || Infinity) - (group.multiple ? inGroup.length : 0)

    setNotices((n) => ({ ...n, [noticeKey]: [] }))
    setProcessing((p) => ({ ...p, [noticeKey]: incoming.length }))
    const added = []
    for (const file of incoming) {
      try {
        if (room <= 0) {
          messages.push(`You've reached the limit of ${totalLimit} files, so ${file.name} was not added.`)
          continue
        }
        if (groupRoom <= 0) {
          messages.push(`You can add up to ${group.max} here, so ${file.name} was not added.`)
          continue
        }
        if (file.size > MAX_FILE_BYTES) {
          messages.push(`${file.name} is larger than 10 MB. Please choose a smaller file.`)
          continue
        }
        const mime = file.type || mimeFromName(file.name)
        const isImage = mime.startsWith('image/')
        if (!isImage && !(group.allowDocs && mime)) {
          messages.push(`${file.name} is not a photo. Please choose a JPG or PNG image.`)
          continue
        }
        let blob = file
        if (isImage) {
          // Keep small PNG logos as PNG so transparency survives.
          const keepPng = groupKey === 'template' && mime === 'image/png' && file.size <= 2 * 1024 * 1024
          if (!keepPng) {
            try {
              blob = await compressImage(file)
            } catch {
              messages.push(`We couldn't open ${file.name}. Try a JPG or PNG photo.`)
              continue
            }
          }
        }
        const meta = { id: uid(), group: groupKey, ref: extra.ref, name: file.name, mime: blob.type || mime, size: blob.size, caption: '', activity: extra.activity || '' }
        blobs.current.set(meta.id, blob)
        try {
          await store.putFile(meta.id, blob)
        } catch {
          messages.push("This browser can't save photos for later. Please keep this tab open until you submit.")
        }
        room--
        groupRoom--
        added.push(meta)
        const url = isImage ? URL.createObjectURL(blob) : null
        setThumbs((t) => (url ? { ...t, [meta.id]: url } : t))
        setFiles((fs) => [...fs, meta])
      } finally {
        setProcessing((p) => ({ ...p, [noticeKey]: Math.max(0, (p[noticeKey] || 1) - 1) }))
      }
    }
    if (added.length) replacing.forEach((f) => removeFile(f.id))
    setNotices((n) => ({ ...n, [noticeKey]: [...new Set(messages)] }))
    if (added.length) setPhotoErrors(({ [`group:${groupKey}`]: _, ...rest }) => rest)
  }

  function removeFile(id) {
    setFiles((fs) => fs.filter((f) => f.id !== id))
    setThumbs(({ [id]: url, ...rest }) => {
      if (url) URL.revokeObjectURL(url)
      return rest
    })
    blobs.current.delete(id)
    store.deleteFile(id)
    setSubmission((s) => {
      if (!s.uploaded[id]) return s
      const { [id]: _, ...uploaded } = s.uploaded
      return { ...s, uploaded }
    })
  }

  function updateFile(id, patch) {
    setFiles((fs) => fs.map((f) => (f.id === id ? { ...f, ...patch } : f)))
    setPhotoErrors((e) => {
      const next = { ...e }
      Object.keys(patch).forEach((k) => delete next[`${k}:${id}`])
      return next
    })
  }

  // ---- Navigation ----
  function goTo(id) {
    setErrors({})
    setPhotoErrors({})
    setReviewError(null)
    setStepId(id)
  }

  function focusFirstError(errs) {
    const first = Object.keys(errs)[0]
    const id = first.includes(':') ? (first.startsWith('group:') ? null : `${first.split(':')[0]}-${first.split(':')[1]}`) : first
    requestAnimationFrame(() => {
      const el = (id && document.getElementById(id)) || document.querySelector('.has-error, .error')
      el?.scrollIntoView({ block: 'center' })
      el?.focus?.({ preventScroll: true })
    })
  }

  function next() {
    if (step.kind === 'photos') {
      const errs = validatePhotos(files, answers)
      if (Object.keys(errs).length) {
        setPhotoErrors(errs)
        return focusFirstError(errs)
      }
    } else {
      const errs = validateStep(step, answers)
      if (Object.keys(errs).length) {
        setErrors(errs)
        return focusFirstError(errs)
      }
    }
    goTo(steps[stepIndex + 1].id)
  }

  function back() {
    if (stepIndex > 0) goTo(steps[stepIndex - 1].id)
  }

  function startForm() {
    setView('form')
    setStepId('basics')
  }

  async function startOver() {
    store.clearDraft()
    await store.clearFiles()
    Object.values(thumbs).forEach((u) => URL.revokeObjectURL(u))
    blobs.current.clear()
    setAnswers(normalizeAnswers())
    setFiles([])
    setThumbs({})
    setSubmission(EMPTY_SUBMISSION)
    setConsent(false)
    setErrors({})
    setPhotoErrors({})
    setNotices({})
    setSub({ phase: 'idle', fileStatus: {}, list: [], failed: [] })
    setShowWelcome(false)
    setSaved(null)
    setStepId('basics')
    setView('intro')
  }

  // ---- Submission ----
  const setFileStatus = (id, status) => setSub((s) => ({ ...s, fileStatus: { ...s.fileStatus, [id]: status } }))

  function checkBeforeSubmit() {
    for (const s of steps) {
      const errs = s.kind === 'photos' ? validatePhotos(files, answers) : s.kind === 'review' ? {} : validateStep(s, answers)
      if (Object.keys(errs).length) return s
    }
    return null
  }

  async function submit({ skipFailed = false } = {}) {
    const badStep = checkBeforeSubmit()
    if (badStep) return setReviewError({ stepId: badStep.id, title: badStep.title })
    if (!consent) return setReviewError({ consent: true })
    setReviewError(null)

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return setSub((s) => ({ ...s, phase: 'error', message: "You seem to be offline. Connect to the internet, then tap Retry." }))
    }

    const id = submission.id || makeSubmissionId()
    let uploaded = { ...submission.uploaded }
    setSubmission({ id, uploaded })
    const list = assignNames(files, uploaded)
    const plan = list.map(({ meta, filename }) => ({
      filename,
      group: GROUP_BY_KEY[meta.group].label,
      caption: meta.caption || '',
      activity: activityLabel(answers, meta.activity),
    }))
    const fileStatus = {}
    list.forEach(({ meta }) => (fileStatus[meta.id] = { state: uploaded[meta.id] ? 'done' : 'waiting' }))
    setSub({ phase: 'sending', list, fileStatus, failed: [], textSaved: false })

    const base = { id, fullName: answers.fullName.trim(), website: honeypot }
    const networkMessage = (err) =>
      err?.fatal ? err.message : navigator.onLine === false ? 'You seem to be offline. Connect to the internet, then tap Retry.' : 'The connection is slow or was lost.'

    // 1. Save the answers first, so the Sheet row exists even if photos fail later.
    try {
      await withRetry(() => postJson({ ...base, action: 'submit', answers: cleanAnswers(answers), files: plan }), { retries: 3 })
    } catch (err) {
      return setSub((s) => ({ ...s, phase: 'error', message: networkMessage(err) }))
    }
    setSub((s) => ({ ...s, phase: 'uploading', textSaved: true }))

    // 2. Photos, one at a time.
    const failed = []
    if (!skipFailed) {
      for (const { meta, filename } of list) {
        if (uploaded[meta.id]) continue
        try {
          setFileStatus(meta.id, { state: 'preparing' })
          const blob = blobs.current.get(meta.id) || (await store.getFile(meta.id))
          if (!blob) throw new Error('missing')
          const data = await blobToBase64(blob)
          await withRetry(
            () =>
              postJson({
                ...base,
                action: 'upload',
                filename,
                mimeType: blob.type || meta.mime,
                caption: meta.caption || '',
                activity: activityLabel(answers, meta.activity),
                data,
              }),
            { retries: 3, onAttempt: (attempt) => setFileStatus(meta.id, { state: 'uploading', attempt }) },
          )
          uploaded = { ...uploaded, [meta.id]: filename }
          setSubmission({ id, uploaded })
          setFileStatus(meta.id, { state: 'done' })
        } catch (err) {
          setFileStatus(meta.id, { state: 'failed' })
          failed.push(meta.name)
          if (navigator.onLine === false) {
            return setSub((s) => ({ ...s, phase: 'error', message: 'Your connection dropped. Your answers and the photos already sent are safe.' }))
          }
        }
      }
      if (failed.length) return setSub((s) => ({ ...s, phase: 'files-failed', failed }))
    }

    // 3. Finish: final status, List of Figures, email.
    setSub((s) => ({ ...s, phase: 'finishing' }))
    const notSent = list.filter((x) => !uploaded[x.meta.id]).map((x) => x.meta.name)
    try {
      await withRetry(() => postJson({ ...base, action: 'finish', files: plan, failedFiles: notSent }), { retries: 3 })
    } catch (err) {
      return setSub((s) => ({ ...s, phase: 'error', message: networkMessage(err) }))
    }

    // Success: only now clear the saved draft.
    store.clearDraft()
    store.clearFiles()
    store.saveLastSubmission({ id, name: answers.fullName.trim(), at: Date.now() })
    setResult({ id, notSent })
    setSub({ phase: 'idle', fileStatus: {}, list: [], failed: [] })
    setView('success')
  }

  const ctx = {
    answers,
    report,
    files,
    thumbs,
    errors,
    photoErrors,
    notices,
    processing,
    totalLimit,
    setField,
    setRepeatField,
    addRepeat,
    removeRepeat,
    addFiles,
    removeFile,
    updateFile,
  }

  if (view === 'intro') return <Intro onStart={startForm} lastSubmission={lastSubmission} headingRef={headingRef} />
  if (view === 'success') return <Success result={result} headingRef={headingRef} />

  const isReview = step.kind === 'review'
  const progress = ((stepIndex + 1) / steps.length) * 100

  return (
    <FormContext.Provider value={ctx}>
      <div className="app">
        <header className="topbar">
          <div className="topbar-row">
            <span className="step-count">
              Step {stepIndex + 1} <span className="of">of {steps.length}</span>
            </span>
            <SavedIndicator saved={saved} />
            <span className="pct">{Math.round(progress)}%</span>
          </div>
          <div className="segments" role="progressbar" aria-label="Form progress" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={stepIndex + 1} aria-valuetext={`Step ${stepIndex + 1} of ${steps.length}`}>
            {steps.map((s, i) => (
              <span key={s.id} className={i < stepIndex ? 'done' : i === stepIndex ? 'current' : ''} />
            ))}
          </div>
        </header>

        <main className="content">
          {showWelcome && (
            <div className="banner" role="status">
              <div className="banner-row">
                <span className="fact-icon">
                  <Icon name="cloud" size={20} />
                </span>
                <p>
                  <strong>Welcome back, we saved your progress.</strong> Continue where you stopped.
                </p>
              </div>
              <div className="row-btns">
                <button type="button" className="btn primary small" onClick={() => setShowWelcome(false)}>
                  Continue
                </button>
                <StartOver onConfirm={startOver} />
              </div>
            </div>
          )}
          {!filesReady && (
            <p className="processing" role="status">
              <span className="spinner" aria-hidden="true" /> Restoring your photos…
            </p>
          )}

          <div className="step-head">
            <span className="step-icon">
              <Icon name={STEP_ICONS[step.id]} size={24} />
            </span>
            <div>
              <p className="eyebrow">Step {stepIndex + 1}</p>
              <h1 ref={headingRef} tabIndex={-1}>
                {step.title}
              </h1>
            </div>
          </div>
          {step.intro && <p className="lead">{step.intro}</p>}
          {(step.highlight || step.reportHighlight) && (
            <p className="highlight">
              <Icon name="star" size={18} /> {(report && step.reportHighlight) || step.highlight}
            </p>
          )}
          {step.example && (
            <div className="example">
              <span className="example-label">
                <Icon name="lightbulb" size={15} /> Example
              </span>
              <p>{step.example}</p>
            </div>
          )}

          {step.kind === 'photos' ? <PhotosStep /> : isReview ? null : <StepFields step={step} />}

          {isReview && (
            <>
              <Review steps={steps} onEdit={(i) => goTo(steps[i].id)} />
              <div className={`field consent${reviewError?.consent ? ' has-error' : ''}`}>
                <label className="check" htmlFor="consent">
                  <input
                    id="consent"
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => {
                      setConsent(e.target.checked)
                      setReviewError(null)
                    }}
                    disabled={submitting}
                  />
                  <span>
                    I agree that my details and photos will be used to prepare my presentation and will not be shared with anyone else.
                    <span className="req"> (required)</span>
                  </span>
                </label>
                {reviewError?.consent && <p className="error">Please tick the box to agree before submitting.</p>}
              </div>
              {reviewError?.stepId && (
                <p className="error">
                  Something needs fixing in <strong>{reviewError.title}</strong>.{' '}
                  <button type="button" className="link" onClick={() => goTo(reviewError.stepId)}>
                    Go to {reviewError.title}
                  </button>
                </p>
              )}
              {/* Honeypot: hidden from people, bots fill it in. */}
              <div className="hp" aria-hidden="true">
                <label htmlFor="website">Website</label>
                <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
              </div>
              {sub.phase !== 'idle' && <SubmitPanel sub={sub} onRetry={() => submit()} onSkipFailed={() => submit({ skipFailed: true })} />}
            </>
          )}

          {!isReview && !showWelcome && stepIndex > 0 && (
            <div className="footer-links">
              <StartOver onConfirm={startOver} subtle />
            </div>
          )}
        </main>

        <nav className="actions" aria-label="Form navigation">
          <button type="button" className="btn secondary" onClick={back} disabled={stepIndex === 0 || submitting}>
            <Icon name="arrowLeft" size={18} /> Back
          </button>
          {isReview ? (
            <button type="button" className="btn primary" onClick={() => submit()} disabled={submitting || sub.phase === 'files-failed' || sub.phase === 'error'}>
              {submitting ? (
                <>
                  <span className="spinner light" aria-hidden="true" /> Submitting…
                </>
              ) : (
                <>
                  Submit <Icon name="check" size={18} strokeWidth={2.5} />
                </>
              )}
            </button>
          ) : (
            <button type="button" className="btn primary" onClick={next} disabled={!filesReady}>
              {steps[stepIndex + 1]?.kind === 'review' ? 'Review answers' : 'Next'} <Icon name="arrowRight" size={18} />
            </button>
          )}
        </nav>
      </div>
    </FormContext.Provider>
  )
}

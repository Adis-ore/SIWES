import { useEffect, useState } from 'react'
import { Icon } from './Icons.jsx'

function HeroArt() {
  return (
    <svg className="hero-art" viewBox="0 0 280 170" aria-hidden="true" focusable="false">
      <circle cx="226" cy="36" r="30" fill="#d7efeb" />
      <circle cx="40" cy="140" r="22" fill="#e9f5f3" />
      {/* report page */}
      <g transform="rotate(6 196 96)">
        <rect x="150" y="34" width="92" height="118" rx="8" fill="#fff" stroke="#cfe3e0" strokeWidth="2" />
        <rect x="164" y="52" width="48" height="7" rx="3.5" fill="#0f766e" />
        <rect x="164" y="70" width="64" height="5" rx="2.5" fill="#d6e3e2" />
        <rect x="164" y="82" width="58" height="5" rx="2.5" fill="#d6e3e2" />
        <rect x="164" y="94" width="62" height="5" rx="2.5" fill="#d6e3e2" />
        <rect x="164" y="112" width="40" height="26" rx="4" fill="#e7f4f2" />
      </g>
      {/* slide */}
      <rect x="28" y="30" width="150" height="94" rx="10" fill="#0f766e" />
      <rect x="44" y="46" width="70" height="8" rx="4" fill="#fff" />
      <rect x="44" y="62" width="46" height="5" rx="2.5" fill="#9fd6ce" />
      <rect x="44" y="96" width="10" height="14" rx="2" fill="#9fd6ce" />
      <rect x="60" y="86" width="10" height="24" rx="2" fill="#fff" />
      <rect x="76" y="78" width="10" height="32" rx="2" fill="#9fd6ce" />
      <rect x="92" y="70" width="10" height="40" rx="2" fill="#fff" />
      <circle cx="146" cy="88" r="18" fill="none" stroke="#9fd6ce" strokeWidth="7" />
      <path d="M146 70a18 18 0 0 1 17 12" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
      <rect x="98" y="124" width="10" height="16" fill="#9aa9a8" />
      <rect x="80" y="138" width="46" height="6" rx="3" fill="#9aa9a8" />
    </svg>
  )
}

const FACTS = [
  { icon: 'clock', title: 'About 15 to 20 minutes', text: "You don't have to finish in one go." },
  { icon: 'book', title: 'Have these ready', text: 'Your logbook, photos from your placement, and details about the organization.' },
  { icon: 'cloud', title: 'Progress saves automatically', text: 'Close the page any time and continue later on this phone.' },
  { icon: 'lightbulb', title: 'Only a few questions are required', text: 'But more detail means better slides and a stronger report.' },
]

export function Intro({ onStart, lastSubmission, headingRef }) {
  return (
    <div className="app">
      <main className="content intro">
        <div className="hero">
          <HeroArt />
          <p className="eyebrow">SIWES presentation and report</p>
          <h1 ref={headingRef} tabIndex={-1}>
            Tell me about your industrial training
          </h1>
          <p className="lead">
            Answer some simple questions and upload a few photos. I'll turn them into your 5 to 10 minute SIWES presentation, your technical report, or both.
          </p>
        </div>
        <ul className="facts">
          {FACTS.map((f) => (
            <li key={f.title}>
              <span className="fact-icon">
                <Icon name={f.icon} size={20} />
              </span>
              <span>
                <strong>{f.title}</strong>
                <span className="fact-text">{f.text}</span>
              </span>
            </li>
          ))}
        </ul>
        {lastSubmission?.id && (
          <p className="notice">
            You already submitted from this phone. Your submission ID is <strong>{lastSubmission.id}</strong>.
          </p>
        )}
        <button type="button" className="btn primary block big" onClick={onStart}>
          Get started <Icon name="arrowRight" size={20} />
        </button>
      </main>
    </div>
  )
}

export function Success({ result, headingRef }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(result.id)
      setCopied(true)
    } catch {
      /* clipboard not available; the ID is visible anyway */
    }
  }
  return (
    <div className="app">
      <main className="content success">
        <svg className="success-check" viewBox="0 0 72 72" aria-hidden="true">
          <circle className="sc-circle" cx="36" cy="36" r="32" />
          <path className="sc-tick" d="M22 37l9 9 19-20" />
        </svg>
        <h1 ref={headingRef} tabIndex={-1}>
          Submitted. Thank you!
        </h1>
        <p className="muted-text">Everything arrived safely.</p>
        <div className="id-card">
          <span className="id-label">Your submission ID</span>
          <span className="sub-id">{result.id}</span>
          <button type="button" className="edit-btn" onClick={copy}>
            <Icon name={copied ? 'check' : 'copy'} size={15} /> {copied ? 'Copied' : 'Copy ID'}
          </button>
        </div>
        <div className="next-card">
          <span className="fact-icon">
            <Icon name="chat" size={20} />
          </span>
          <p>
            <strong>I'll contact you on WhatsApp soon.</strong> Keep your ID in case you need to ask about your submission.
          </p>
        </div>
        {result.notSent?.length > 0 && (
          <p className="notice warn">
            These files did not upload: {result.notSent.join(', ')}. Please send them to me on WhatsApp with your submission ID.
          </p>
        )}
      </main>
    </div>
  )
}

export function SavedIndicator({ saved }) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (!saved) return
    setVisible(true)
    if (!saved.ok) return
    const t = setTimeout(() => setVisible(false), 2500)
    return () => clearTimeout(t)
  }, [saved])
  return (
    <span className={`saved${visible ? ' show' : ''}${saved && !saved.ok ? ' bad' : ''}`} role="status" aria-live="polite">
      {saved && (saved.ok ? <><Icon name="cloud" size={15} /> Saved</> : "Couldn't save on this phone")}
    </span>
  )
}

export function StartOver({ onConfirm, subtle }) {
  const [asking, setAsking] = useState(false)
  if (!asking)
    return (
      <button type="button" className={subtle ? 'link muted' : 'btn secondary small'} onClick={() => setAsking(true)}>
        Start over
      </button>
    )
  return (
    <div className="confirm" role="group" aria-label="Confirm start over">
      <p>This deletes all your answers and photos on this phone. Are you sure?</p>
      <div className="row-btns">
        <button type="button" className="btn danger small" onClick={onConfirm}>
          Yes, delete everything
        </button>
        <button type="button" className="btn secondary small" onClick={() => setAsking(false)}>
          Cancel
        </button>
      </div>
    </div>
  )
}

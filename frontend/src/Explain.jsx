import { useEffect, useState } from 'react'
import { api } from './api'
import { mmss } from './layout'

const signed = (s) => (s === 0 ? 'no change' : (s > 0 ? '+' : '-') + mmss(Math.abs(s)))

export default function Explain({ jobId, boxLabel, onClose }) {
  const [info, setInfo] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    setInfo(null); setError('')
    api.list(`jobs/${jobId}/explain`).then(setInfo).catch((e) => setError(e.message))
  }, [jobId])

  const max = info ? Math.max(1, ...info.factors.map((f) => Math.abs(f.seconds))) : 1

  return (
    <div className="card explain">
      <div className="cardhead">
        <h2>Why job #{jobId} {boxLabel ? `(${boxLabel}) ` : ''}is expected to take {info?.expectedSeconds != null ? mmss(info.expectedSeconds) : '...'}</h2>
        <button className="link plain" onClick={onClose}>Close</button>
      </div>
      {error && <p className="msg">{error}</p>}
      {info && (
        <>
          <p className="hint" style={{ marginTop: 0 }}>
            {info.method === 'MODEL'
              ? <>The prediction model learned this from past jobs. Compared with a typical job in this warehouse (usual walk of {info.typicalWalkMeters} m, floor 1, normal box, mid-morning, about {mmss(info.baseSeconds)}), this job differs like this:</>
              : <>The prediction model has not learned yet, so this uses the simple starting rule: 90 seconds, plus 30 for each floor above the first, plus 20 for a heavy box.</>}
          </p>
          <div className="hbars">
            {info.factors.map((f) => (
              <div className="hrow wide" key={f.label}>
                <span>{f.label}<small>{f.detail}</small></span>
                <div className="track"><div className={'fill ' + (f.seconds > 0 ? 'rule' : 'good')} style={{ width: (Math.abs(f.seconds) / max) * 100 + '%' }} /></div>
                <b className={f.seconds > 0 ? 'slow' : f.seconds < 0 ? 'fast' : ''}>{signed(f.seconds)}</b>
              </div>
            ))}
          </div>
          <p className="hint">
            {info.method === 'MODEL' && 'These are rough, because the factors work together. '}
            {info.actualSeconds != null && <>The real time was {mmss(info.actualSeconds)}. </>}
            The worker is never part of the prediction, so a slow or fast person does not change the expected time. It only shows up in their pace score.
          </p>
        </>
      )}
    </div>
  )
}

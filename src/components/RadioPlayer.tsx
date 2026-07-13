import { useEffect, useRef, useState } from 'react'
import { registerClick, type Station } from '../api/radioBrowser'

const CLIP_SECONDS = 15

interface Props {
  station: Station
}

export function RadioPlayer({ station }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [remaining, setRemaining] = useState(CLIP_SECONDS)
  const [starting, setStarting] = useState(false)
  const clickedRef = useRef(false)

  // Reset per station.
  useEffect(() => {
    clickedRef.current = false
    setPlaying(false)
    setRemaining(CLIP_SECONDS)
    setStarting(false)
  }, [station.stationuuid])

  useEffect(() => {
    if (!playing) return
    const startedAt = performance.now()
    const startRemaining = remaining
    const tick = setInterval(() => {
      const left = startRemaining - (performance.now() - startedAt) / 1000
      if (left <= 0) {
        audioRef.current?.pause()
        setPlaying(false)
        setRemaining(0)
      } else {
        setRemaining(left)
      }
    }, 100)
    return () => clearInterval(tick)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing])

  const toggle = async () => {
    const audio = audioRef.current
    if (!audio) return
    if (playing) {
      audio.pause()
      setPlaying(false)
      return
    }
    if (remaining <= 0) setRemaining(CLIP_SECONDS) // replay: fresh 15s window
    setStarting(true)
    try {
      await audio.play()
      if (!clickedRef.current) {
        clickedRef.current = true
        registerClick(station.stationuuid)
      }
      setPlaying(true)
    } catch {
      // stream failed at play time; probe already vetted it, so this is rare
    } finally {
      setStarting(false)
    }
  }

  const pct = (remaining / CLIP_SECONDS) * 100

  return (
    <div className="player">
      <audio ref={audioRef} src={station.url_resolved} preload="auto" />
      <button className="play-btn" onClick={toggle} disabled={starting}>
        {starting ? '…' : playing ? '❚❚' : remaining <= 0 ? '↻' : '▶'}
      </button>
      <div className="player-meta">
        <div className="player-label">
          {playing ? 'On air — somewhere on Earth' : remaining <= 0 ? 'Clip over — replay or guess' : 'Mystery station'}
        </div>
        <div className="timer-bar">
          <div className="timer-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="timer-text">{Math.ceil(remaining)}s</div>
      </div>
    </div>
  )
}

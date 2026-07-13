import { byCca2, flagEmoji } from '../data/countries'
import { TOTAL_ROUNDS, type Outcome } from '../game/useGame'
import { MAX_POINTS } from '../game/scoring'

export function ScoreHeader({ roundNumber, totalScore }: { roundNumber: number; totalScore: number }) {
  return (
    <div className="score-header">
      <span>
        Round <strong>{roundNumber}</strong> / {TOTAL_ROUNDS}
      </span>
      <span>
        Score <strong>{totalScore.toLocaleString()}</strong>
      </span>
    </div>
  )
}

export function FinalScore({ outcomes, onRestart }: { outcomes: Outcome[]; onRestart: () => void }) {
  const total = outcomes.reduce((s, o) => s + o.points, 0)
  return (
    <div className="final-score">
      <h2>Final score: {total.toLocaleString()} / {(MAX_POINTS * TOTAL_ROUNDS).toLocaleString()}</h2>
      <ol className="recap">
        {outcomes.map((o, i) => (
          <li key={i}>
            {flagEmoji(o.round.station.countrycode)} {byCca2.get(o.round.station.countrycode)?.name}
            {' — '}
            {o.guessCca2 === o.round.station.countrycode
              ? 'correct'
              : `guessed ${byCca2.get(o.guessCca2)?.name}, ${Math.round(o.distanceKm).toLocaleString()} km off`}
            {' · '}
            <strong>{o.points.toLocaleString()} pts</strong>
          </li>
        ))}
      </ol>
      <button className="primary-btn" onClick={onRestart}>
        Play again
      </button>
    </div>
  )
}

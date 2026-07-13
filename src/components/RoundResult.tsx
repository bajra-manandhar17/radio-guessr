import { byCca2, flagEmoji } from '../data/countries'
import { TOTAL_ROUNDS, type Outcome } from '../game/useGame'
import { MAX_POINTS } from '../game/scoring'

interface Props {
  outcome: Outcome
  roundNumber: number
  onNext: () => void
}

export function RoundResult({ outcome, roundNumber, onNext }: Props) {
  const { round, guessCca2, distanceKm, points } = outcome
  const actualCountry = byCca2.get(round.station.countrycode)
  const guessCountry = byCca2.get(guessCca2)
  const correct = guessCca2 === round.station.countrycode

  return (
    <div className="round-result">
      <div className="result-station">
        {flagEmoji(round.station.countrycode)} <strong>{round.station.name}</strong>
        {' — '}
        {actualCountry?.name ?? round.station.countrycode}
      </div>
      <div className="result-numbers">
        {correct ? (
          <span className="result-correct">Correct country!</span>
        ) : (
          <span>
            You guessed {guessCountry?.name} — <strong>{Math.round(distanceKm).toLocaleString()} km</strong> away
          </span>
        )}
        <span className="result-points">
          +{points.toLocaleString()} / {MAX_POINTS.toLocaleString()} pts
        </span>
      </div>
      <button className="primary-btn" onClick={onNext}>
        {roundNumber >= TOTAL_ROUNDS ? 'See final score' : 'Next round →'}
      </button>
    </div>
  )
}

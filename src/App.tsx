import { useState } from 'react'
import { useGame } from './game/useGame'
import { byCca2 } from './data/countries'
import { WorldMap } from './components/WorldMap'
import { RadioPlayer } from './components/RadioPlayer'
import { RoundResult } from './components/RoundResult'
import { FinalScore, ScoreHeader } from './components/ScoreBoard'
import './App.css'

export default function App() {
  const game = useGame()
  const [selected, setSelected] = useState<string | null>(null)

  const lastOutcome = game.outcomes[game.outcomes.length - 1]

  const confirmGuess = () => {
    if (selected) {
      game.guess(selected)
      setSelected(null)
    }
  }

  const nextRound = () => {
    setSelected(null)
    game.next()
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>📻 RadioGuessr</h1>
        {(game.phase === 'playing' || game.phase === 'result') && (
          <ScoreHeader roundNumber={game.roundNumber} totalScore={game.totalScore} />
        )}
      </header>

      {game.phase === 'idle' && (
        <div className="intro">
          <p>
            A live radio station from a random country plays for 15 seconds.
            Listen, then click the country you think it broadcasts from. 5 rounds, up to 5,000 points each.
          </p>
          {game.error && <p className="error">{game.error}</p>}
          <button className="primary-btn" onClick={game.start}>
            Start game
          </button>
        </div>
      )}

      {game.phase === 'loading' && <div className="loading">Tuning the dial…</div>}

      {game.phase === 'playing' && game.round && (
        <>
          <RadioPlayer station={game.round.station} />
          <WorldMap selected={selected} onSelect={setSelected} />
          <div className="guess-bar">
            {selected ? (
              <>
                <span>Guess: <strong>{byCca2.get(selected)?.name}</strong></span>
                <button className="primary-btn" onClick={confirmGuess}>
                  Confirm guess
                </button>
              </>
            ) : (
              <span className="hint">Click a country on the map</span>
            )}
          </div>
        </>
      )}

      {game.phase === 'result' && lastOutcome && (
        <>
          <WorldMap
            selected={lastOutcome.guessCca2}
            result={{
              guess: byCca2.get(lastOutcome.guessCca2)!.latlng,
              actual: lastOutcome.round.actual,
              actualCca2: lastOutcome.round.station.countrycode,
            }}
          />
          <RoundResult outcome={lastOutcome} roundNumber={game.roundNumber} onNext={nextRound} />
        </>
      )}

      {game.phase === 'finished' && <FinalScore outcomes={game.outcomes} onRestart={game.start} />}

      <footer className="app-footer">
        Streams &amp; data from the community-run{' '}
        <a href="https://www.radio-browser.info" target="_blank" rel="noreferrer">
          Radio Browser
        </a>{' '}
        project.
      </footer>
    </div>
  )
}

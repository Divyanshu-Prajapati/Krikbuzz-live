import styles from './askMatch.module.css'
import { useState } from 'react'
import { Sparkles, Mic, MicOff, ArrowUp } from 'lucide-react'
import Button from '../common/button/button'
import Panel from '../common/panel/panel'
import { matchApi } from '../../services/matchApi'
import { useVoice } from '../../hooks/useVoice'
export default function AskMatch({ room: { id, live, data } }) {
  const [question, type] = useState(''),
    [response, answer] = useState(null),
    [error, report] = useState(''),
    [pending, busy] = useState(false)
  const mic = useVoice(type, report)
  async function send(q) {
    if (!q.trim() || pending) return
    type(q)
    answer(null)
    busy(true)
    report('')
    try {
      answer(await matchApi(id, '/ask', { question: q }))
    } catch (e) {
      report(e.message)
    } finally {
      busy(false)
    }
  }
  return (
    <Panel
      icon={Sparkles}
      title="Ask the match"
      action={
        <small>
          {data.aiChatOnly
            ? 'Rules mode · AI reserved for Fan Chat'
            : data.matchReady
              ? 'Grounded in the scorecard'
              : 'Rules mode · AI offline'}
        </small>
      }
    >
      <p>Ask about this game’s players, totals or recent deliveries.</p>
      <div className={styles.chips}>
        {[
          'Who is the top scorer?',
          'How many boundaries?',
          'What is the run rate?',
          'What happened last ball?',
        ].map((q) => (
          <button key={q} disabled={pending || !live} onClick={() => send(q)}>
            {q}
          </button>
        ))}
      </div>
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault()
          send(question)
        }}
      >
        <input
          aria-label="Question"
          placeholder="Ask about this game…"
          maxLength={300}
          value={question}
          onChange={(e) => type(e.target.value)}
        />
        {mic.supported && (
          <button
            type="button"
            aria-label={mic.listening ? 'Cancel dictation' : 'Dictate question'}
            onClick={mic.toggle}
          >
            {mic.listening ? <MicOff /> : <Mic size={20} />}
          </button>
        )}
        <Button aria-label="Ask" disabled={!live || pending || !question.trim() || mic.listening}>
          <ArrowUp size={19} />
        </Button>
      </form>
      {mic.listening && <small>Listening… tap again to cancel.</small>}
      {error && <p role="alert">{error}</p>}
      <div role="status">
        {pending
          ? 'Checking the scorecard…'
          : response && (
              <div className={styles.result}>
                <p>{response.answer}</p>
                <small>
                  Through delivery #{response.asOf} ·{' '}
                  {response.source === 'AI' ? 'AI interpreted' : 'Match rules'}
                </small>
              </div>
            )}
      </div>
    </Panel>
  )
}

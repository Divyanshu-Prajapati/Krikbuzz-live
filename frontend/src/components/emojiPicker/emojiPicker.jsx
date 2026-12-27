import styles from './emojiPicker.module.css'
import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
const choices = [
  '🔥',
  '👏',
  '🏏',
  '😂',
  '❤️',
  '🙌',
  '💯',
  '🥳',
  '😅',
  '🤯',
  '😎',
  '👍',
  '💪',
  '😮',
  '😬',
  '😢',
  '🥶',
  '🤝',
  '🎯',
  '⚡',
]
export default function EmojiPicker({ onPick, onClose }) {
  const pop = useRef(null)
  useEffect(() => {
    const outside = (e) => {
      if (!pop.current?.parentElement.contains(e.target)) onClose()
    }
    window.addEventListener('pointerdown', outside)
    return () => window.removeEventListener('pointerdown', outside)
  }, [onClose])
  return (
    <div
      role="group"
      aria-label="Choose a reaction"
      ref={pop}
      className={styles.picker}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose()
      }}
    >
      <div>
        <strong>Reactions</strong>
        <button type="button" onClick={onClose} aria-label="Close reactions">
          <X size={17} />
        </button>
      </div>
      {choices.map((emoji) => (
        <button key={emoji} type="button" onClick={() => onPick(emoji)}>
          {emoji}
        </button>
      ))}
    </div>
  )
}

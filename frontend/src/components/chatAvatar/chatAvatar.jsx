import styles from './chatAvatar.module.css'
export default function ChatAvatar({ name, userId }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase()
  const shade = Array.from(userId).reduce((n, letter) => (n * 31 + letter.codePointAt(0)) % 7, 0)
  return (
    <span className={styles.avatar} data-tone={shade} aria-hidden="true">
      {initials}
    </span>
  )
}

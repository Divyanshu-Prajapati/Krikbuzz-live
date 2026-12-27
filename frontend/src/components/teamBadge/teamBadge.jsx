import styles from './teamBadge.module.css'
export default function TeamBadge({ id }) {
  const tiger = id === 'MUM'
  return (
    <svg aria-hidden="true" className={styles.badge} viewBox="0 0 64 70">
      <path
        fill={tiger ? '#ffb437' : '#80c8ff'}
        d="M32 1 61 11 58 41Q53 59 32 69 10 59 6 41L3 11Z"
      />
      <path
        fill={tiger ? '#311d1b' : '#10284a'}
        d="M32 4 58 13 55 40Q51 56 32 65 13 56 9 40L6 13Z"
      />
      {tiger ? (
        <g fill="#ffab28">
          <path d="M10 15 23 18 32 15 41 18 54 15 51 28 55 41 47 39 46 48 39 46 32 56 25 46 18 48 17 39 9 41 13 28Z" />
          <path
            fill="#351919"
            d="m24 17 8 12 8-12-6 3-2 5-2-5ZM11 23l12 10-10-4 3 4 9 3-2 6-4-6-8 1 6-3ZM53 23 41 33l10-4-3 4-9 3 2 6 4-6 8 1-6-3ZM27 40h10l-5 6Z"
          />
          <path fill="#fff1ca" d="M17 26l11 6-5 1Zm30 0-11 6 5 1ZM23 44l5-3 4 6 4-6 5 3-9 7Z" />
        </g>
      ) : (
        <g>
          <path fill="#3090eb" d="M9 18 49 22 36 31 49 35 32 56 11 30 27 35Z" />
          <path fill="#effaff" d="m9 15 32 5 9 8 6 3-4 10-3-6-10 2-11 11 4-13-17-9 19 3Z" />
          <path fill="#10284a" d="m30 22 16 5-5 2Zm9 11 11-2-4 3Z" />
        </g>
      )}
    </svg>
  )
}

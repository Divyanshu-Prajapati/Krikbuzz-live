import styles from './button.module.css'
import { Link } from 'react-router-dom'
export default function Button({ to, light = false, children, ...props }) {
  const Tag = to ? Link : 'button'
  return (
    <Tag to={to} className={light ? styles.light : styles.primary} {...props}>
      {children}
    </Tag>
  )
}

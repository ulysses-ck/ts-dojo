import type { ButtonHTMLAttributes, ReactNode } from 'react'
import styles from './Button.module.css'

export type ButtonVariant = 'primary' | 'ghost'

/** Builds the shared button classes for elements that are not `<button>`. */
export function buttonClassName(variant: ButtonVariant = 'ghost', extra?: string): string {
  return [styles.button, styles[variant], extra].filter(Boolean).join(' ')
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  /** Optional keyboard hint rendered in a trailing `<kbd>`. */
  shortcut?: string
  children: ReactNode
}

export function Button({
  variant = 'ghost',
  shortcut,
  className,
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  return (
    <button type={type} className={buttonClassName(variant, className)} {...props}>
      {children}
      {shortcut && <kbd className={styles.shortcut}>{shortcut}</kbd>}
    </button>
  )
}

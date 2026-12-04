import { useEffect, useState } from 'react'
import { getLocale } from '../paraglide/runtime.js'

function formatParisDate(date: Date, locale: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris',
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  }).formatToParts(date)
  const day = parts.find((p) => p.type === 'day')?.value ?? '--'
  const month = parts.find((p) => p.type === 'month')?.value ?? '--'
  const year = parts.find((p) => p.type === 'year')?.value ?? '--'
  return locale === 'fr' ? `${day}.${month}.${year}` : `${month}.${day}.${year}`
}

function formatParisTime(date: Date) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date)
}

export function LiveClock() {
  const locale = getLocale()
  const [dateStr, setDateStr] = useState('--.--.--')
  const [time, setTime] = useState('--:--:--')

  useEffect(() => {
    const update = () => {
      const now = new Date()
      setDateStr(formatParisDate(now, locale))
      setTime(formatParisTime(now))
    }
    update()
    const id = window.setInterval(update, 1000)
    return () => window.clearInterval(id)
  }, [locale])

  return (
    <span className="whitespace-nowrap tabular-nums text-foreground/70">
      D{dateStr} / T{time}
      <span className="hidden text-foreground/45 sm:inline"> PARIS</span>
    </span>
  )
}

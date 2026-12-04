import { createServerFn } from '@tanstack/react-start'

const BIRTH_YEAR = 1985
const BIRTH_MONTH = 10
const BIRTH_DAY = 8

export const getServerDateInfo = createServerFn({ method: 'GET' }).handler(
  () => {
    const now = new Date()
    const year = now.getFullYear()
    const month = now.getMonth() + 1
    const day = now.getDate()
    let age = year - BIRTH_YEAR
    if (month < BIRTH_MONTH || (month === BIRTH_MONTH && day < BIRTH_DAY)) {
      age -= 1
    }
    return { year, age }
  },
)

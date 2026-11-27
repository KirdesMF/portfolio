import { createServerFn } from '@tanstack/react-start'

export type WeatherCondition =
  | 'clear'
  | 'partly_cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'thunderstorm'

export interface WeatherData {
  city: string
  temperature: number
  condition: WeatherCondition
}

const CITY = 'Bussy-en-Othe'
const LATITUDE = 48.0199
const LONGITUDE = 3.513
const CACHE_TTL_MS = 10 * 60 * 1000

let cached: { data: WeatherData; expiresAt: number } | null = null

function mapWmoCode(code: number): WeatherCondition {
  if (code === 0) return 'clear'
  if (code === 1 || code === 2) return 'partly_cloudy'
  if (code === 3) return 'cloudy'
  if (code === 45 || code === 48) return 'fog'
  if (code >= 51 && code <= 57) return 'drizzle'
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if (code >= 95) return 'thunderstorm'
  return 'cloudy'
}

export const getWeather = createServerFn({ method: 'GET' }).handler(
  async (): Promise<WeatherData | null> => {
    const now = Date.now()
    if (cached && cached.expiresAt > now) {
      return cached.data
    }

    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${LATITUDE}&longitude=${LONGITUDE}&current=temperature_2m,weather_code&timezone=Europe%2FParis`
      const response = await fetch(url, { signal: AbortSignal.timeout(3000) })
      if (!response.ok) return cached?.data ?? null

      const json = (await response.json()) as {
        current?: { temperature_2m?: number; weather_code?: number }
      }

      const temperature = json.current?.temperature_2m
      const weatherCode = json.current?.weather_code
      if (typeof temperature !== 'number' || typeof weatherCode !== 'number') {
        return cached?.data ?? null
      }

      const data: WeatherData = {
        city: CITY,
        temperature: Math.round(temperature),
        condition: mapWmoCode(weatherCode),
      }
      cached = { data, expiresAt: now + CACHE_TTL_MS }
      return data
    } catch {
      return cached?.data ?? null
    }
  },
)

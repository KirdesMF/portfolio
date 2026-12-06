declare module 'cloudflare:workers' {
  export interface D1PreparedStatementLike {
    bind: (...values: Array<unknown>) => D1PreparedStatementLike
    first: <T = Record<string, unknown>>(colName?: string) => Promise<T | null>
    all: <T = Record<string, unknown>>() => Promise<{ results: Array<T> }>
    run: () => Promise<unknown>
  }

  export interface D1DatabaseLike {
    prepare: (query: string) => D1PreparedStatementLike
    exec: (query: string) => Promise<unknown>
  }

  export const env: {
    VISITS_DB?: D1DatabaseLike
  }
}

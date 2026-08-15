import type { DshApi } from './index'

declare global {
  interface Window {
    dshAPI: DshApi
  }
}

export {}

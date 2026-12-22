declare const __KB_DEV__: boolean
declare const __KB_MG_WORKER_SHA256__: string

export const IS_HARDENED_BUILD = typeof __KB_DEV__ === 'undefined' || !__KB_DEV__
export const MG_WORKER_SHA256 = typeof __KB_MG_WORKER_SHA256__ === 'string' ? __KB_MG_WORKER_SHA256__ : ''

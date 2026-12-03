import { es } from './es'

/**
 * Every user-facing text. To add English: create ./en with the same files, typed as `Strings`,
 * and TypeScript fails until every key is translated.
 */
export type Strings = typeof es

export const strings: Strings = es

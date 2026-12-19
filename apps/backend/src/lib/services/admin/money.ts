/**
 * The price/currency rules shared by every priced thing an admin can write.
 *
 * Offerings (`products.ts`) and their sizes (`sizes.ts`) both store money in
 * `NUMERIC(12,2)` columns with no CHECK behind them, so the pattern is the only
 * thing standing between a typo and either a Postgres 22P02 (uncaught 500) or a
 * stored negative amount that lowers reported spend (#625). One definition, so
 * the two cannot drift into accepting different spellings of the same price.
 */

/** A price is money: a fixed-point decimal, and never negative. */
export const PRICE_PATTERN = /^\d{1,10}(\.\d{1,2})?$/

export const PRICE_MESSAGE = 'The price must be a non-negative amount with at most two decimals'

/** ISO 4217 style, after upper-casing — 'eur' is a spelling of 'EUR', not a second currency. */
export const CURRENCY_PATTERN = /^[A-Z]{3}$/

export const CURRENCY_MESSAGE = 'The currency must be a three-letter code'

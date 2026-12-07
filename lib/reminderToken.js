import crypto from 'crypto'

// Jeton de désinscription signé : empêche de désinscrire quelqu'un d'autre
export function unsubscribeToken(userId) {
  return crypto.createHmac('sha256', process.env.CRON_SECRET || '').update(String(userId)).digest('hex').slice(0, 32)
}

export function checkUnsubscribeToken(userId, token) {
  if (!process.env.CRON_SECRET || !userId || !token) return false
  const expected = unsubscribeToken(userId)
  return expected.length === token.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token))
}

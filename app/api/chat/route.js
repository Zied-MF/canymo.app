import { requireUser, consumeWindowQuota } from '../../../lib/serverAuth'

// Modèle et limites fixés côté serveur : le navigateur ne peut pas les choisir.
const MODEL = 'claude-sonnet-5-5'
const MIN_TOKENS = 4000 // la réflexion du modèle compte dans max_tokens
const MAX_TOKENS = 12000
const MAX_PROMPT_CHARS = 20000

// La génération d'un programme complet peut dépasser 60 s
export const maxDuration = 120

export async function POST(req) {
  const auth = await requireUser(req, { kind: 'chat', maxPerDay: 30, anonMaxPerDay: 6 })
  if (auth.error) return auth.error

  let body
  try { body = await req.json() } catch { return Response.json({ error: 'Requête invalide' }, { status: 400 }) }

  const messages = Array.isArray(body?.messages) ? body.messages : []
  const clean = messages
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(0, 6)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_PROMPT_CHARS) }))
  if (!clean.length || clean[0].role !== 'user') return Response.json({ error: 'Message manquant' }, { status: 400 })

  // « Semaine difficile » : une seule régénération tous les 7 jours
  if (body?.purpose === 'hard-week') {
    const limited = await consumeWindowQuota(auth.supabase, { kind: 'hard-week', max: 1, days: 7 })
    if (limited) return limited
  }

  const requested = Number(body?.max_tokens) || MIN_TOKENS
  const maxTokens = Math.min(Math.max(requested, MIN_TOKENS), MAX_TOKENS)

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, messages: clean }),
  })
  const data = await res.json()
  return Response.json(data, { status: res.status })
}

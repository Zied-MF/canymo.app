// Vérification côté serveur : l'appel doit venir d'un utilisateur connecté,
// et chaque utilisateur a un quota quotidien par type d'appel.
// Les comptes anonymes (programme créé sans compte) ont un quota réduit.
import { createClient } from '@supabase/supabase-js'

export async function requireUser(req, { kind, maxPerDay, anonMaxPerDay = maxPerDay }) {
  const header = req.headers.get('authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) return { error: Response.json({ error: 'Connexion requise' }, { status: 401 }) }

  // Client Supabase qui agit avec les droits de l'utilisateur (son jeton)
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data?.user) return { error: Response.json({ error: 'Session invalide' }, { status: 401 }) }

  const max = data.user.is_anonymous ? anonMaxPerDay : maxPerDay
  if (max <= 0) return { error: Response.json({ error: 'Crée ton compte pour utiliser cette fonction.' }, { status: 403 }) }

  const { data: allowed, error: quotaErr } = await supabase.rpc('consume_api_quota', { p_kind: kind, p_max: max })
  if (quotaErr) return { error: Response.json({ error: 'Quota indisponible' }, { status: 503 }) }
  if (!allowed) return { error: Response.json({ error: 'Limite quotidienne atteinte, réessaie demain.' }, { status: 429 }) }

  return { user: data.user, supabase }
}

// Quota sur une fenêtre glissante (ex. 1 « semaine difficile » tous les 7 jours).
export async function consumeWindowQuota(supabase, { kind, max, days }) {
  const { data: allowed, error } = await supabase.rpc('consume_api_quota_window', { p_kind: kind, p_max: max, p_days: days })
  if (error) return Response.json({ error: 'Quota indisponible' }, { status: 503 })
  if (!allowed) return Response.json({ error: 'Tu as déjà ajusté une semaine difficile ces 7 derniers jours.' }, { status: 429 })
  return null
}

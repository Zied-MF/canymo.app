import { createClient } from '@supabase/supabase-js'
import { checkUnsubscribeToken } from '../../../lib/reminderToken'

const page = (msg) => new Response(
  `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Canymo</title></head>
  <body style="font-family:Arial,sans-serif;background:#FFFAF4;color:#1C3D2A;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:24px">
  <div style="max-width:420px;text-align:center"><h1 style="font-size:22px">${msg}</h1>
  <p><a href="https://app.canymo.com" style="color:#2D6444">Retour à Canymo</a></p></div></body></html>`,
  { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
)

export async function GET(request) {
  const { searchParams } = new URL(request.url)
  const userId = searchParams.get('u')
  const token = searchParams.get('t')
  if (!checkUnsubscribeToken(userId, token) || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return page('Lien de désinscription invalide.')
  }
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { error } = await admin.from('profiles').update({ weigh_reminders: false }).eq('id', userId)
  return page(error ? 'Une erreur est survenue, réessaie plus tard.' : 'C’est noté : tu ne recevras plus les rappels de pesée.')
}

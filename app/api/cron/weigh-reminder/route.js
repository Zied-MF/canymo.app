import { createClient } from '@supabase/supabase-js'
import { Resend } from 'resend'
import { unsubscribeToken } from '../../../../lib/reminderToken'

// Rappel hebdomadaire de pesée, lancé par Vercel Cron (voir vercel.json).
// Variables d'environnement nécessaires : CRON_SECRET, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY.

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

export async function GET(request) {
  if (!process.env.CRON_SECRET || request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'Non autorisé' }, { status: 401 })
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return Response.json({ error: 'SUPABASE_SERVICE_ROLE_KEY manquante' }, { status: 500 })
  }

  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const resend = new Resend(process.env.RESEND_API_KEY)

  const { data: dogs, error } = await admin.from('dogs').select('id,name,user_id').eq('status', 'active')
  if (error) return Response.json({ error: error.message }, { status: 500 })

  // Un seul e-mail par personne, même avec plusieurs chiens
  const byUser = new Map()
  for (const d of dogs || []) {
    if (!d.user_id) continue
    if (!byUser.has(d.user_id)) byUser.set(d.user_id, [])
    byUser.get(d.user_id).push(d)
  }

  const since = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10)
  let sent = 0
  let skipped = 0

  for (const [userId, userDogs] of byUser) {
    const { data: profile } = await admin.from('profiles').select('email,first_name,weigh_reminders').eq('id', userId).single()
    if (profile && profile.weigh_reminders === false) { skipped++; continue }

    // Chiens sans pesée depuis 6 jours
    const due = []
    for (const d of userDogs) {
      const { data: recent } = await admin.from('daily_logs').select('id').eq('dog_id', d.id)
        .not('weight_logged', 'is', null).gte('date', since).limit(1)
      if (!recent?.length) due.push(d)
    }
    if (!due.length) { skipped++; continue }

    let email = profile?.email
    if (!email) {
      const { data: u } = await admin.auth.admin.getUserById(userId)
      email = u?.user?.email
    }
    if (!email) { skipped++; continue }

    const names = due.map((d) => escapeHtml(d.name || 'ton chien'))
    const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`
    const hello = profile?.first_name ? `Bonjour ${escapeHtml(profile.first_name)},` : 'Bonjour,'
    const unsub = `https://app.canymo.com/api/unsubscribe?u=${userId}&t=${unsubscribeToken(userId)}`

    const { error: sendErr } = await resend.emails.send({
      from: 'Canymo <contact@canymo.com>',
      to: email,
      subject: `C'est le jour de la pesée de ${due.map((d) => d.name || 'ton chien').join(' et ')}`,
      headers: { 'List-Unsubscribe': `<${unsub}>` },
      html: `
        <!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"/></head>
        <body style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #1A1209;">
          <p>${hello}</p>
          <p>C'est le jour de la pesée de <strong>${list}</strong>. Une pesée par semaine suffit : Canymo ajuste ensuite la ration automatiquement selon le rythme de perte de poids.</p>
          <p style="margin: 28px 0;">
            <a href="https://app.canymo.com" style="background:#1C3D2A;color:#FFFAF4;padding:12px 22px;border-radius:100px;text-decoration:none;font-weight:bold;">Enregistrer la pesée</a>
          </p>
          <p style="color:#9A8070;font-size:12px;line-height:1.6;">Astuce : pèse ton chien le même jour et à la même heure, avant son repas.<br/>
          Tu ne veux plus recevoir ces rappels ? <a href="${unsub}" style="color:#9A8070;">Se désinscrire</a>.</p>
        </body></html>`,
    })
    if (sendErr) skipped++
    else sent++
  }

  return Response.json({ sent, skipped })
}

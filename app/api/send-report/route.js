import { Resend } from 'resend';
import { requireUser } from '../../../lib/serverAuth';

const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i;

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function POST(request) {
  // Réservé aux utilisateurs connectés, 5 envois par jour au maximum
  const auth = await requireUser(request, { kind: 'send-report', maxPerDay: 5, anonMaxPerDay: 0 });
  if (auth.error) return auth.error;

  try {
    const { vetEmail, dogName, reportText } = await request.json();

    if (!vetEmail || !dogName || !reportText) {
      return Response.json({ error: 'Paramètres manquants' }, { status: 400 });
    }
    if (!EMAIL_RE.test(vetEmail) || vetEmail.length > 200) {
      return Response.json({ error: 'Adresse e-mail invalide' }, { status: 400 });
    }

    // Le rapport est reçu en texte brut et échappé : aucun HTML venant du navigateur n'est envoyé
    const safeName = escapeHtml(String(dogName).slice(0, 60));
    const safeReport = escapeHtml(String(reportText).slice(0, 15000)).replace(/\n/g, '<br/>');
    const sender = escapeHtml(auth.user.email || 'un utilisateur de Canymo');

    const resend = new Resend(process.env.RESEND_API_KEY);
    const { data, error } = await resend.emails.send({
      from: 'Canymo <contact@canymo.com>',
      to: vetEmail,
      replyTo: auth.user.email || undefined,
      subject: `Rapport de santé de ${String(dogName).slice(0, 60)} — Canymo`,
      html: `
        <!DOCTYPE html>
        <html lang="fr">
        <head><meta charset="UTF-8"/></head>
        <body style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #1A1209;">
          <div style="background: #1C3D2A; padding: 20px 24px; border-radius: 12px; margin-bottom: 24px;">
            <h1 style="color: #fff; margin: 0; font-size: 22px;">Rapport de santé — ${safeName}</h1>
            <p style="color: #A7D3B7; margin: 6px 0 0; font-size: 13px;">Envoyé par ${sender} via Canymo</p>
          </div>
          <div style="background: #FFFAF4; border: 1px solid #E5D5C0; border-radius: 10px; padding: 20px; margin-bottom: 20px; font-family: 'Courier New', monospace; font-size: 13px; line-height: 1.6;">
            ${safeReport}
          </div>
          <hr style="border: none; border-top: 1px solid #E5D5C0; margin: 20px 0;"/>
          <p style="color: #9A8070; font-size: 12px; line-height: 1.6;">
            Ce rapport est fourni à titre informatif et ne remplace pas un examen vétérinaire.<br/>
            Pour répondre au propriétaire du chien, réponds simplement à cet e-mail.
          </p>
        </body>
        </html>
      `,
    });

    if (error) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return Response.json({ success: true, id: data.id });
  } catch (err) {
    return Response.json({ error: "Erreur lors de l'envoi" }, { status: 500 });
  }
}

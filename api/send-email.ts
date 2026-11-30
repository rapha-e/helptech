import nodemailer from 'nodemailer';

declare const process: { env: Record<string, string | undefined> };

/**
 * Vercel Serverless Function — Disparo Seguro de E-mails Transacionais (HelpTech Informática)
 *
 * MODO 1 (RECOMENDADO SEM DOMÍNIO PRÓPRIO — 100% GRATUITO):
 *   Envia direto pelo Gmail oficial (helptechinfoinformatica@gmail.com) via Senha de App:
 *     GMAIL_USER         = helptechinfoinformatica@gmail.com
 *     GMAIL_APP_PASSWORD = xxxx xxxx xxxx xxxx (Senha de App de 16 dígitos do Google)
 *
 * MODO 2 (OPCIONAL COM DOMÍNIO PRÓPRIO):
 *     RESEND_API_KEY = re_xxxxxxxxxxxxxxxxxxxx
 *     EMAIL_FROM     = HelpTech Suporte <suporte@seudominio.com.br>
 */

interface SendEmailRequestBody {
  to?: string | string[];
  subject?: string;
  html?: string;
  from?: string;
  replyTo?: string;
}

export default async function handler(req: any, res: any) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed. Use POST.' });
  }

  try {
    const body: SendEmailRequestBody =
      typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};

    const recipients = Array.isArray(body.to)
      ? body.to.filter((e) => typeof e === 'string' && e.includes('@'))
      : typeof body.to === 'string' && body.to.includes('@')
      ? [body.to]
      : [];

    if (recipients.length === 0 || !body.subject || !body.html) {
      return res.status(400).json({
        ok: false,
        error: 'Parâmetros obrigatórios ausentes: to, subject e html.'
      });
    }

    // 1. PRIORIDADE: Gmail SMTP (Gratuito e não exige domínio próprio)
    const gmailUser = process.env.GMAIL_USER;
    const gmailAppPassword = process.env.GMAIL_APP_PASSWORD;

    if (gmailUser && gmailAppPassword) {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: gmailUser.trim(),
          pass: gmailAppPassword.replace(/\s+/g, '')
        }
      });

      const info = await transporter.sendMail({
        from: `HelpTech Informática <${gmailUser.trim()}>`,
        to: recipients.join(', '),
        subject: body.subject,
        html: body.html,
        replyTo: body.replyTo || gmailUser.trim()
      });

      return res.status(200).json({
        ok: true,
        provider: 'gmail_smtp',
        id: info.messageId || null,
        recipients
      });
    }

    // 2. FALLBACK: Resend API (caso configurado com domínio próprio)
    const resendApiKey = process.env.RESEND_API_KEY;
    if (resendApiKey) {
      const fromAddress =
        process.env.EMAIL_FROM ||
        body.from ||
        'HelpTech Informática <onboarding@resend.dev>';

      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: fromAddress,
          to: recipients,
          subject: body.subject,
          html: body.html,
          reply_to: body.replyTo || 'helptechinfoinformatica@gmail.com'
        })
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        return res.status(response.status).json({
          ok: false,
          error: data?.message || data?.error || `Falha no provedor Resend (HTTP ${response.status})`
        });
      }

      return res.status(200).json({
        ok: true,
        provider: 'resend',
        id: data?.id || null,
        recipients
      });
    }

    return res.status(503).json({
      ok: false,
      error:
        'Nenhum provedor de e-mail configurado na Vercel. Configure GMAIL_USER e GMAIL_APP_PASSWORD nas variáveis de ambiente.'
    });
  } catch (err: any) {
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Erro interno ao despachar e-mail.'
    });
  }
}

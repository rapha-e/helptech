/**
 * Vercel Serverless Function — Disparo Seguro de E-mails Transacionais (HelpTech Informática)
 * Mantém a chave RESEND_API_KEY protegida no servidor (sem expor no navegador e sem bloqueio de CORS).
 *
 * Variáveis de ambiente na Vercel:
 *   RESEND_API_KEY = re_xxxxxxxxxxxxxxxxxxxx
 *   EMAIL_FROM     = HelpTech Suporte <suporte@seudominio.com.br> (ou onboarding@resend.dev para testes)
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

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      ok: false,
      error: 'RESEND_API_KEY não configurada nas variáveis de ambiente da Vercel.'
    });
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

    const fromAddress =
      process.env.EMAIL_FROM ||
      body.from ||
      'HelpTech Informática <onboarding@resend.dev>';

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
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
      id: data?.id || null,
      recipients
    });
  } catch (err: any) {
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Erro interno ao despachar e-mail.'
    });
  }
}

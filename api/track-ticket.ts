import { createClient } from '@supabase/supabase-js';

declare const process: { env: Record<string, string | undefined> };

function maskPhone(phone?: string | null): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 8) return '***';
  const ddd = digits.length >= 10 ? `(${digits.slice(0, 2)}) ` : '';
  const last4 = digits.slice(-4);
  return `${ddd}*****-${last4}`;
}

/**
 * Vercel Serverless Function — Consulta Pública Segura de Acompanhamento de Chamado (LGPD)
 * Aceita EXCLUSIVAMENTE `token` (preferencial) ou `protocol` (número da OS).
 * Não permite busca por telefone/dados pessoais e mascara telefone/documentos na resposta.
 */
export default async function handler(req: any, res: any) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return res.status(503).json({ ok: false, error: 'Supabase não configurado no servidor.' });
  }

  const token = typeof req.query?.token === 'string' ? req.query.token.replace(/\s+/g, '') : '';
  const protocol = typeof req.query?.protocol === 'string' ? req.query.protocol.trim().toUpperCase() : '';

  if (!token && protocol.length < 8) {
    return res.status(400).json({
      ok: false,
      error: 'Informe o Número completo da OS (ex: OS-2026-00010) ou o Token de Rastreio (tk_...).'
    });
  }

  try {
    const sb = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    let query = sb
      .from('tickets')
      .select(
        `
        *,
        schools(name, address, regional_coordinations(name)),
        ticket_categories(name),
        technicians(name),
        ticket_quotes(*)
      `
      )
      .order('created_at', { ascending: false })
      .limit(1);

    if (token) {
      query = query.eq('tracking_token', token);
    } else {
      query = query.eq('protocol', protocol);
    }

    const { data, error } = await query;

    if (error) {
      return res.status(200).json({ ok: false, rows: [], error: error.message });
    }

    // Sanitização LGPD: mascara telefone e remove documentos pessoais na resposta pública
    const sanitized = (data || []).map((row: any) => ({
      ...row,
      requester_phone: maskPhone(row.requester_phone),
      requester_email: undefined,
      school_representative_doc: row.school_representative_doc ? '***.***.***-**' : null
    }));

    return res.status(200).json({ ok: true, rows: sanitized });
  } catch (err: any) {
    return res.status(500).json({ ok: false, rows: [], error: err?.message || 'Erro interno.' });
  }
}

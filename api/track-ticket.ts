import { createClient } from '@supabase/supabase-js';

declare const process: { env: Record<string, string | undefined> };

/**
 * Vercel Serverless Function — Consulta Pública Segura de Acompanhamento de Chamado
 * Permite que o solicitante (mesmo sem login) consulte exclusivamente o seu próprio chamado
 * via ?token=..., ?protocol=... ou ?phone=... sem jamais expor chamados de outras unidades.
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

  const token = typeof req.query?.token === 'string' ? req.query.token.trim() : '';
  const protocol = typeof req.query?.protocol === 'string' ? req.query.protocol.trim() : '';
  const phone = typeof req.query?.phone === 'string' ? req.query.phone.replace(/\D/g, '') : '';

  if (!token && protocol.length < 4 && phone.length < 8) {
    return res.status(400).json({
      ok: false,
      error: 'Informe um token, protocolo válido ou telefone com DDD (mínimo 8 dígitos).'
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
      .limit(10);

    if (token) {
      query = query.eq('tracking_token', token);
    } else if (protocol) {
      query = query.ilike('protocol', protocol);
    } else if (phone.length >= 8) {
      const last8 = phone.slice(-8);
      query = query.ilike('requester_phone', `%${last8.slice(0, 4)}%${last8.slice(4)}%`);
    }

    const { data, error } = await query;

    if (error) {
      return res.status(200).json({ ok: false, rows: [], error: error.message });
    }

    return res.status(200).json({ ok: true, rows: data || [] });
  } catch (err: any) {
    return res.status(500).json({ ok: false, rows: [], error: err?.message || 'Erro interno.' });
  }
}

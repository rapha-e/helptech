/**
 * Serviço de Notificações por E-mail - HelpTech Informática
 * Dispara automaticamente e-mails a cada nova solicitação para:
 *   1. Central de Suporte HelpTech (helptechinfoinformatica@gmail.com)
 *   2. E-mail do Solicitante / Escola
 *   3. E-mail do Técnico Designado
 */

import type { Ticket, Technician } from '../data/seedData';

export const HELPTECH_CENTRAL_EMAIL = 'helptechinfoinformatica@gmail.com';

export interface EmailLogEntry {
  id: string;
  timestamp: string;
  recipients: string[];
  subject: string;
  ticketProtocol: string;
  status: 'enviado' | 'simulado' | 'falha';
  provider: string;
  messageId?: string;
  error?: string;
}

const STORAGE_KEY_EMAIL_CONFIG = 'helptech_email_config_v1';
const STORAGE_KEY_EMAIL_LOGS = 'helptech_email_logs_v1';

export interface EmailConfig {
  enabled: boolean;
  provider: 'gmail' | 'resend' | 'webhook' | 'simulated';
  resendApiKey?: string;
  fromEmail: string;
  webhookUrl?: string;
}

export const DEFAULT_EMAIL_CONFIG: EmailConfig = {
  enabled: true,
  provider: (import.meta.env.VITE_EMAIL_PROVIDER as any) || 'gmail',
  resendApiKey: import.meta.env.VITE_RESEND_API_KEY || '',
  fromEmail: import.meta.env.VITE_FROM_EMAIL || 'HelpTech Informática <helptechinfoinformatica@gmail.com>',
  webhookUrl: import.meta.env.VITE_EMAIL_WEBHOOK_URL || ''
};

export function getEmailConfig(): EmailConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_EMAIL_CONFIG);
    if (raw) {
      return { ...DEFAULT_EMAIL_CONFIG, ...JSON.parse(raw) };
    }
  } catch (err) {
    console.error('Falha ao ler configuração de e-mail:', err);
  }
  return DEFAULT_EMAIL_CONFIG;
}

export function saveEmailConfig(config: EmailConfig) {
  try {
    localStorage.setItem(STORAGE_KEY_EMAIL_CONFIG, JSON.stringify(config));
  } catch (err) {
    console.error('Falha ao salvar configuração de e-mail:', err);
  }
}

export function getEmailLogs(): EmailLogEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_EMAIL_LOGS);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error('Falha ao ler logs de e-mail:', err);
  }
  return [];
}

function recordEmailLog(entry: Omit<EmailLogEntry, 'id' | 'timestamp'>) {
  try {
    const logs = getEmailLogs();
    const newEntry: EmailLogEntry = {
      ...entry,
      id: `eml-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString()
    };
    const updated = [newEntry, ...logs].slice(0, 50);
    localStorage.setItem(STORAGE_KEY_EMAIL_LOGS, JSON.stringify(updated));
  } catch (err) {
    console.warn('Erro ao gravar log de e-mail:', err);
  }
}

/**
 * Gera o template HTML profissional do e-mail de nova solicitação
 */
export function generateNewTicketEmailHtml(params: {
  ticket: Ticket;
  tech?: Technician | null;
  requesterEmail?: string;
  trackingUrl: string;
}): string {
  const { ticket, tech, requesterEmail, trackingUrl } = params;

  const urgencyBadgeColor = {
    critica: '#dc2626',
    alta: '#ea580c',
    media: '#d97706',
    baixa: '#2563eb'
  }[ticket.urgency_level] || '#2563eb';

  return `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <title>Nova Solicitação - ${ticket.protocol}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f1f5f9; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.06); border: 1px solid #e2e8f0;">
          
          <!-- Cabeçalho -->
          <tr>
            <td style="background-color: #0f172a; padding: 24px; text-align: left;">
              <table width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <h1 style="color: #ffffff; font-size: 20px; font-weight: 800; margin: 0; letter-spacing: -0.5px;">
                      HELP TECH INFORMÁTICA
                    </h1>
                    <p style="color: #94a3b8; font-size: 11px; margin: 4px 0 0 0;">
                      Service Desk & Field Service — Escolas Públicas do DF
                    </p>
                  </td>
                  <td align="right">
                    <span style="background-color: ${urgencyBadgeColor}; color: #ffffff; font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 9999px; text-transform: uppercase;">
                      ${ticket.urgency_level}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Destaque do Protocolo -->
          <tr>
            <td style="padding: 24px; background-color: #f8fafc; border-bottom: 1px solid #e2e8f0;">
              <p style="margin: 0 0 10px 0; font-size: 13px; color: #334155;">
                Olá, <strong>${ticket.requester_name}</strong>! Sua solicitação foi registrada com sucesso em nosso sistema. Confira abaixo o resumo completo e os dados para acompanhar o atendimento em tempo real.
              </p>
              <span style="font-size: 11px; font-weight: bold; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">
                Protocolo Oficial da Solicitação
              </span>
              <div style="font-size: 24px; font-weight: 900; color: #0284c7; margin-top: 4px; font-family: monospace;">
                ${ticket.protocol}
              </div>
              <div style="font-size: 13px; color: #475569; margin-top: 4px;">
                <strong>${ticket.school_name}</strong> &bull; CRE ${ticket.cre_name}
              </div>
              <div style="font-size: 11.5px; color: #64748b; margin-top: 3px;">
                Abertura: ${new Date(ticket.created_at).toLocaleString('pt-BR')} &bull; Endereço: ${ticket.school_address}
              </div>
            </td>
          </tr>

          <!-- Detalhes do Chamado -->
          <tr>
            <td style="padding: 24px;">
              <h2 style="font-size: 14px; font-weight: 800; color: #0f172a; margin: 0 0 16px 0; border-left: 4px solid #0284c7; padding-left: 8px;">
                Detalhes da Ocorrência Técnica
              </h2>

              <table width="100%" cellspacing="0" cellpadding="6" style="font-size: 12px; margin-bottom: 16px;">
                <tr>
                  <td width="35%" style="color: #64748b; font-weight: bold;">Categoria do Defeito:</td>
                  <td style="color: #0f172a;">${ticket.category_name}</td>
                </tr>
                <tr>
                  <td style="color: #64748b; font-weight: bold;">Título do Problema:</td>
                  <td style="color: #0f172a; font-weight: bold;">${ticket.title}</td>
                </tr>
                <tr>
                  <td style="color: #64748b; font-weight: bold;">Patrimônio / Equipamento:</td>
                  <td style="color: #0f172a;">${ticket.equipment_patrimony || 'Não informado'}</td>
                </tr>
                <tr>
                  <td style="color: #64748b; font-weight: bold;">Solicitante Responsável:</td>
                  <td style="color: #0f172a;">${ticket.requester_name} (${ticket.requester_role})</td>
                </tr>
                <tr>
                  <td style="color: #64748b; font-weight: bold;">Contato WhatsApp:</td>
                  <td style="color: #0f172a;">${ticket.requester_phone}</td>
                </tr>
                ${requesterEmail ? `
                <tr>
                  <td style="color: #64748b; font-weight: bold;">E-mail do Solicitante:</td>
                  <td style="color: #0f172a;">${requesterEmail}</td>
                </tr>` : ''}
              </table>

              <!-- Descrição -->
              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; margin-bottom: 20px;">
                <span style="font-size: 11px; font-weight: bold; color: #64748b; text-transform: uppercase; display: block; margin-bottom: 6px;">
                  Descrição Completa do Defeito:
                </span>
                <p style="margin: 0; font-size: 12.5px; line-height: 1.5; color: #334155; white-space: pre-wrap;">
                  ${ticket.description}
                </p>
              </div>

              <!-- Técnico Designado -->
              <div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 14px; margin-bottom: 24px;">
                <span style="font-size: 11px; font-weight: bold; color: #166534; text-transform: uppercase; display: block; margin-bottom: 6px;">
                  👷 Técnico Credenciado Designado:
                </span>
                ${tech ? `
                  <div style="font-size: 13px; font-weight: bold; color: #14532d;">${tech.name}</div>
                  <div style="font-size: 11.5px; color: #15803d; margin-top: 2px;">
                    E-mail: <strong>${tech.email}</strong> &bull; Telefone: <strong>${tech.phone}</strong>
                  </div>
                  <div style="font-size: 11px; color: #166534; margin-top: 4px;">
                    Base Regional: ${tech.primary_cre_name} (Raio: ${tech.radius_km} km)
                  </div>
                ` : `
                  <div style="font-size: 12px; color: #15803d; font-style: italic;">
                    Chamado na fila de triagem da Controladoria Central para alocação do técnico mais próximo.
                  </div>
                `}
              </div>

              <!-- Bloco de Dados para Acompanhamento Online -->
              <div style="background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 16px; margin-bottom: 20px;">
                <span style="font-size: 11px; font-weight: 800; color: #1e40af; text-transform: uppercase; letter-spacing: 0.5px; display: block; margin-bottom: 8px;">
                  🔎 Dados para Acompanhar sua Solicitação Online
                </span>
                <table width="100%" cellspacing="0" cellpadding="4" style="font-size: 12px; color: #1e3a8a;">
                  <tr>
                    <td width="38%" style="font-weight: bold;">Número da OS (Protocolo):</td>
                    <td style="font-family: monospace; font-weight: 800; font-size: 13px;">${ticket.protocol}</td>
                  </tr>
                  <tr>
                    <td style="font-weight: bold;">Token de Rastreio (Exclusivo):</td>
                    <td style="font-family: monospace; font-weight: 700; font-size: 11.5px; word-break: break-all; background-color: #dbeafe; padding: 4px 8px; border-radius: 6px;">${ticket.tracking_token}</td>
                  </tr>
                  <tr>
                    <td style="font-weight: bold;">Link Direto:</td>
                    <td style="word-break: break-all;">
                      <a href="${trackingUrl}" style="color: #0284c7; text-decoration: underline;">${trackingUrl}</a>
                    </td>
                  </tr>
                </table>
                <p style="margin: 10px 0 0 0; font-size: 11px; color: #475569; line-height: 1.45;">
                  Clique no botão abaixo ou acesse o <strong>Portal da Escola → Acompanhar Meus Chamados</strong> e informe o <strong>Token de Rastreio</strong> ou o <strong>Número da OS</strong> acima (consulta protegida pela LGPD, sem exposição de dados pessoais).
                </p>
              </div>

              <!-- Botão de Ação -->
              <div style="text-align: center; margin: 20px 0 12px 0;">
                <a href="${trackingUrl}" style="background-color: #0284c7; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: bold; padding: 13px 28px; border-radius: 10px; display: inline-block; box-shadow: 0 2px 6px rgba(2, 132, 199, 0.35);">
                  Acompanhar Minha Solicitação Online
                </a>
              </div>
            </td>
          </tr>

          <!-- Rodapé Institucional Oficial -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 18px 24px; text-align: center; font-size: 10.5px; color: #64748b; line-height: 1.6;">
              <strong style="color: #334155;">HELP TECH INFO &bull; SUPORTE & FIELD SERVICE</strong><br>
              CNPJ: 44.761.507/0001-33 &bull; Inscrição Estadual: 08.106.375/001-11<br>
              Telefones: (61) 99214-4732 / (61) 99229-5814<br>
              Quadra 317 casa 28 Del Lago II &bull; Bairro Itapoã &bull; Brasília - DF<br>
              <span style="font-size: 9.5px; color: #94a3b8; display: block; margin-top: 6px;">
                Este e-mail é gerado automaticamente pelo Sistema Operacional de Gestão de Suporte Escolar HelpTech.
              </span>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * Dispara e-mails para os 3 destinatários obrigatórios a cada nova solicitação:
 *  1. helptechinfoinformatica@gmail.com
 *  2. E-mail do Solicitante / Escola
 *  3. E-mail do Técnico Designado
 */
export async function sendNewTicketNotificationEmails(params: {
  ticket: Ticket;
  tech?: Technician | null;
  requesterEmail?: string;
  schoolContactEmail?: string;
}): Promise<{ success: boolean; recipients: string[]; message: string }> {
  const { ticket, tech, requesterEmail, schoolContactEmail } = params;
  const config = getEmailConfig();

  // 1. Monta a lista consolidada de destinatários únicos
  const recipientsSet = new Set<string>();

  // Destinatário 1: Central HelpTech
  recipientsSet.add(HELPTECH_CENTRAL_EMAIL);

  // Destinatário 2: Solicitante ou E-mail Institucional da Escola
  const schoolEmail = requesterEmail || ticket.requester_email || schoolContactEmail;
  if (schoolEmail && schoolEmail.includes('@')) {
    recipientsSet.add(schoolEmail.trim());
  }

  // Se houver técnico atribuído na abertura, dispara em paralelo o e-mail dedicado de Aceitar/Recusar para o técnico
  if (tech?.email && tech.email.includes('@')) {
    sendTechnicianDispatchEmail({ ticket, tech }).catch((err) =>
      console.warn('[Email Técnico] Erro no disparo dedicado:', err)
    );
  }

  const recipients = Array.from(recipientsSet);
  const subject = `[NOVA SOLICITAÇÃO] ${ticket.protocol} - ${ticket.school_name} (${ticket.urgency_level.toUpperCase()})`;

  const trackingUrl = typeof window !== 'undefined'
    ? `${window.location.origin}/?protocol=${encodeURIComponent(ticket.protocol)}&token=${encodeURIComponent(ticket.tracking_token)}`
    : `https://helptech-escolas-df.vercel.app/?protocol=${encodeURIComponent(ticket.protocol)}`;

  const htmlBody = generateNewTicketEmailHtml({
    ticket,
    tech,
    requesterEmail: schoolEmail,
    trackingUrl
  });

  // Modo Simulado explícito ou desativado
  if (!config.enabled || config.provider === 'simulated') {
    console.info(`[E-mail Simulado] Disparo automático para: ${recipients.join(', ')}\nAssunto: ${subject}`);
    recordEmailLog({
      recipients,
      subject,
      ticketProtocol: ticket.protocol,
      status: 'simulado',
      provider: 'Modo Simulado / Local'
    });
    return {
      success: true,
      recipients,
      message: `E-mails simulados e registrados com sucesso para: ${recipients.join(', ')}`
    };
  }

  // Envio Real via Serverless Function da Vercel (/api/send-email -> Gmail SMTP ou Resend)
  if (config.provider === 'gmail' || config.provider === 'resend') {
    try {
      const res = await fetch('/api/send-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: config.fromEmail || `HelpTech Informática <${HELPTECH_CENTRAL_EMAIL}>`,
          to: recipients,
          subject,
          html: htmlBody,
          replyTo: HELPTECH_CENTRAL_EMAIL
        })
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }

      const providerLabel =
        json?.provider === 'gmail_smtp' ? 'Gmail SMTP (Vercel)' : 'Resend API (Vercel)';

      recordEmailLog({
        recipients,
        subject,
        ticketProtocol: ticket.protocol,
        status: 'enviado',
        provider: providerLabel,
        messageId: json?.id
      });

      return {
        success: true,
        recipients,
        message: `E-mails enviados via ${providerLabel} para: ${recipients.join(', ')}`
      };
    } catch (err: any) {
      const errMsg = err?.message || 'Falha no envio via /api/send-email';
      console.warn('[Email Error]', errMsg);
      recordEmailLog({
        recipients,
        subject,
        ticketProtocol: ticket.protocol,
        status: 'falha',
        provider: config.provider === 'gmail' ? 'Gmail SMTP (Vercel)' : 'Resend API (Vercel)',
        error: errMsg
      });
      return { success: false, recipients, message: errMsg };
    }
  }

  return { success: true, recipients, message: 'Processamento concluído.' };
}

/**
 * Gera template HTML exclusivo para o Técnico Designado informando sobre o chamado recebido
 * com botões diretos para ACEITAR / RECUSAR no PWA e abrir a rota no Google Maps.
 */
export function generateTechnicianDispatchEmailHtml(params: {
  ticket: Ticket;
  tech: Technician;
  techActionUrl: string;
  googleMapsUrl: string;
}): string {
  const { ticket, tech, techActionUrl, googleMapsUrl } = params;

  const urgencyBadgeColor = {
    critica: '#dc2626',
    alta: '#ea580c',
    media: '#d97706',
    baixa: '#2563eb'
  }[ticket.urgency_level] || '#2563eb';

  return `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <title>Despacho Técnico - ${ticket.protocol}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f1f5f9; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.06); border: 1px solid #e2e8f0;">
          
          <!-- Cabeçalho -->
          <tr>
            <td style="background-color: #064e3b; padding: 22px 24px; text-align: left;">
              <table width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <h1 style="color: #ffffff; font-size: 19px; font-weight: 800; margin: 0;">
                      🚨 NOVO CHAMADO ATRIBUÍDO A VOCÊ
                    </h1>
                    <p style="color: #a7f3d0; font-size: 11.5px; margin: 4px 0 0 0;">
                      HelpTech Informática &bull; Despacho de Campo (Field Service)
                    </p>
                  </td>
                  <td align="right">
                    <span style="background-color: ${urgencyBadgeColor}; color: #ffffff; font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 9999px; text-transform: uppercase;">
                      ${ticket.urgency_level}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Aviso de Ação (Aceitar ou Recusar) -->
          <tr>
            <td style="padding: 22px 24px; background-color: #ecfdf5; border-bottom: 1px solid #a7f3d0;">
              <p style="margin: 0 0 8px 0; font-size: 13.5px; color: #064e3b;">
                Olá, <strong>${tech.name}</strong>! Uma Ordem de Serviço foi designada para o seu atendimento.
              </p>
              <p style="margin: 0 0 12px 0; font-size: 12px; color: #047857;">
                ⏱️ <strong>Ação necessária:</strong> acesse o painel do técnico pelo botão abaixo em até <strong>20 minutos</strong> para <strong>ACEITAR</strong> ou <strong>RECUSAR</strong> este chamado.
              </p>
              <div style="font-size: 22px; font-weight: 900; color: #047857; font-family: monospace;">
                ${ticket.protocol}
              </div>
              <div style="font-size: 13px; color: #0f172a; margin-top: 4px;">
                <strong>${ticket.school_name}</strong> &bull; CRE ${ticket.cre_name}
              </div>
            </td>
          </tr>

          <!-- Dados da OS para o Técnico -->
          <tr>
            <td style="padding: 22px 24px;">
              <table width="100%" cellspacing="0" cellpadding="6" style="font-size: 12px; margin-bottom: 16px;">
                <tr>
                  <td width="34%" style="color: #64748b; font-weight: bold;">Endereço da Escola:</td>
                  <td style="color: #0f172a;">${ticket.school_address}</td>
                </tr>
                <tr>
                  <td style="color: #64748b; font-weight: bold;">Defeito / Serviço:</td>
                  <td style="color: #0f172a; font-weight: bold;">${ticket.title}</td>
                </tr>
                <tr>
                  <td style="color: #64748b; font-weight: bold;">Categoria:</td>
                  <td style="color: #0f172a;">${ticket.category_name}</td>
                </tr>
                <tr>
                  <td style="color: #64748b; font-weight: bold;">Nº Patrimônio:</td>
                  <td style="color: #0f172a;">${ticket.equipment_patrimony || 'Não informado'}</td>
                </tr>
                <tr>
                  <td style="color: #64748b; font-weight: bold;">Solicitante / Contato:</td>
                  <td style="color: #0f172a;">${ticket.requester_name} (${ticket.requester_role}) &bull; <strong>${ticket.requester_phone}</strong></td>
                </tr>
              </table>

              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; margin-bottom: 22px;">
                <span style="font-size: 11px; font-weight: bold; color: #64748b; text-transform: uppercase; display: block; margin-bottom: 6px;">
                  Descrição do Problema:
                </span>
                <p style="margin: 0; font-size: 12.5px; line-height: 1.5; color: #334155; white-space: pre-wrap;">
                  ${ticket.description}
                </p>
              </div>

              <!-- Botões de Ação do Técnico -->
              <div style="text-align: center; margin: 20px 0 10px 0;">
                <a href="${techActionUrl}" style="background-color: #059669; color: #ffffff; text-decoration: none; font-size: 13.5px; font-weight: 800; padding: 14px 28px; border-radius: 10px; display: inline-block; box-shadow: 0 2px 6px rgba(5, 150, 105, 0.35); margin-bottom: 10px;">
                  ✅ Aceitar ou Recusar Chamado Agora
                </a>
                <br>
                <a href="${googleMapsUrl}" style="background-color: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; text-decoration: none; font-size: 12px; font-weight: bold; padding: 9px 20px; border-radius: 8px; display: inline-block; margin-top: 6px;">
                  📍 Abrir Rota no Google Maps
                </a>
              </div>

              <p style="margin: 14px 0 0 0; font-size: 11px; color: #64748b; text-align: center; word-break: break-all;">
                Link direto: <a href="${techActionUrl}" style="color: #059669;">${techActionUrl}</a>
              </p>
            </td>
          </tr>

          <!-- Rodapé -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 16px 24px; text-align: center; font-size: 10.5px; color: #64748b; line-height: 1.6;">
              <strong style="color: #334155;">HELP TECH INFO &bull; CENTRAL DE DESPACHO</strong><br>
              Suporte ao Técnico: (61) 99214-4732 / (61) 99229-5814
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * Envia e-mail dedicado ao Técnico Designado para ele ACEITAR ou RECUSAR o chamado recebido.
 */
export async function sendTechnicianDispatchEmail(params: {
  ticket: Ticket;
  tech: Technician;
}): Promise<{ success: boolean; message: string }> {
  const { ticket, tech } = params;
  if (!tech.email || !tech.email.includes('@')) {
    return { success: false, message: 'Técnico sem e-mail cadastrado.' };
  }

  const config = getEmailConfig();
  const baseUrl =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://helptech-escolas-df.vercel.app';
  const techActionUrl = `${baseUrl}/?view=tecnico&techId=${encodeURIComponent(tech.id)}&ticketId=${encodeURIComponent(ticket.id)}`;
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${ticket.school_name}, ${ticket.school_address}, Brasília - DF`)}`;

  const subject = `[ACEITAR / RECUSAR] ${ticket.protocol} - ${ticket.school_name} (${ticket.urgency_level.toUpperCase()})`;
  const htmlBody = generateTechnicianDispatchEmailHtml({
    ticket,
    tech,
    techActionUrl,
    googleMapsUrl
  });

  if (!config.enabled || config.provider === 'simulated') {
    recordEmailLog({
      recipients: [tech.email.trim()],
      subject,
      ticketProtocol: ticket.protocol,
      status: 'simulado',
      provider: 'Modo Simulado / Local (Técnico)'
    });
    return { success: true, message: `E-mail de despacho simulado para ${tech.email}` };
  }

  try {
    const res = await fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: config.fromEmail || `HelpTech Informática <${HELPTECH_CENTRAL_EMAIL}>`,
        to: [tech.email.trim()],
        subject,
        html: htmlBody,
        replyTo: HELPTECH_CENTRAL_EMAIL
      })
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || `HTTP ${res.status}`);
    }

    const providerLabel =
      json?.provider === 'gmail_smtp' ? 'Gmail SMTP (Técnico)' : 'Resend API (Técnico)';

    recordEmailLog({
      recipients: [tech.email.trim()],
      subject,
      ticketProtocol: ticket.protocol,
      status: 'enviado',
      provider: providerLabel,
      messageId: json?.id
    });

    return { success: true, message: `E-mail de Aceitar/Recusar enviado para ${tech.email}` };
  } catch (err: any) {
    const errMsg = err?.message || 'Falha no envio do e-mail ao técnico.';
    recordEmailLog({
      recipients: [tech.email.trim()],
      subject,
      ticketProtocol: ticket.protocol,
      status: 'falha',
      provider: 'Gmail SMTP (Técnico)',
      error: errMsg
    });
    return { success: false, message: errMsg };
  }
}

/**
 * Dispara um e-mail de teste imediato pela rota /api/send-email para validar a configuração do Gmail na Vercel
 */
export async function sendTestEmail(targetEmail: string): Promise<{ success: boolean; message: string }> {
  const cleanTarget = (targetEmail || HELPTECH_CENTRAL_EMAIL).trim();
  const subject = '[TESTE] HelpTech Informática — Envio Automático via Gmail Ativo';
  const html = `
    <div style="font-family: Arial, sans-serif; padding: 20px; background: #f8fafc; color: #0f172a;">
      <div style="max-width: 560px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px;">
        <h2 style="margin: 0 0 8px; color: #1d4ed8;">HelpTech Informática</h2>
        <p style="margin: 0 0 12px; font-size: 14px;">
          Este é um <strong>e-mail de teste</strong> confirmando que o disparo automático via <strong>Gmail SMTP na Vercel</strong> está funcionando perfeitamente!
        </p>
        <p style="margin: 0; font-size: 12px; color: #64748b;">
          Destinatário testado: <strong>${cleanTarget}</strong><br/>
          Horário: ${new Date().toLocaleString('pt-BR')}
        </p>
      </div>
    </div>
  `.trim();

  try {
    const res = await fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: [cleanTarget],
        subject,
        html,
        replyTo: HELPTECH_CENTRAL_EMAIL
      })
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || `HTTP ${res.status}`);
    }
    recordEmailLog({
      recipients: [cleanTarget],
      subject,
      ticketProtocol: 'TESTE',
      status: 'enviado',
      provider: json?.provider === 'gmail_smtp' ? 'Gmail SMTP (Vercel)' : 'Resend API (Vercel)',
      messageId: json?.id
    });
    return {
      success: true,
      message: `E-mail de teste entregue com sucesso para ${cleanTarget}! Confira sua caixa de entrada.`
    };
  } catch (err: any) {
    const errMsg = err?.message || 'Erro ao conectar em /api/send-email.';
    recordEmailLog({
      recipients: [cleanTarget],
      subject,
      ticketProtocol: 'TESTE',
      status: 'falha',
      provider: 'Gmail SMTP (Vercel)',
      error: errMsg
    });
    return { success: false, message: errMsg };
  }
}

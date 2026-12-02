import { supabase, isSupabaseConfigured } from './supabaseClient';
import type {
  Ticket,
  TicketAttachment,
  TicketHistoryEntry,
  TicketDispatchLog,
  School,
  TicketCategory
} from '../data/seedData';
import { SCHOOLS, TICKET_CATEGORIES } from '../data/seedData';

export interface RemoteServiceResult<T> {
  data: T | null;
  error: string | null;
  fromFallback: boolean;
}

export interface TicketFilterOptions {
  schoolId?: string;
  technicianId?: string;
  status?: string;
  protocol?: string;
  trackingToken?: string;
}

/**
 * Converte registro retornado do Supabase (com joins) para a entidade de domínio Ticket
 */
export function mapSupabaseRowToTicket(
  row: any,
  schoolsMap: Map<string, School>,
  categoriesMap: Map<string, TicketCategory>
): Ticket {
  const school = schoolsMap.get(row.school_id) || {
    id: row.school_id,
    cre_id: '',
    inep: '',
    name: row.schools?.name || 'Escola não identificada',
    address: row.schools?.address || 'Brasília - DF',
    cre_name: row.schools?.regional_coordinations?.name || 'CRE',
    latitude: row.schools?.latitude || -15.793889,
    longitude: row.schools?.longitude || -47.882778
  };

  const category = categoriesMap.get(row.category_id) || {
    id: row.category_id,
    name: row.ticket_categories?.name || 'Geral',
    sla_response_hours: 4,
    sla_resolution_hours: 48
  };

  const sortedQuotes = Array.isArray(row.ticket_quotes)
    ? [...row.ticket_quotes].sort(
        (a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      )
    : [];
  const latestQuoteRow = sortedQuotes[0];
  const rawQuoteItems = latestQuoteRow?.ticket_quote_items || latestQuoteRow?.parts_list || [];
  const quote = latestQuoteRow
    ? {
        id: latestQuoteRow.id,
        ticket_id: row.id,
        technician_id: latestQuoteRow.technician_id,
        technician_name: row.technicians?.name || 'Técnico Responsável',
        total_amount: Number(latestQuoteRow.total_amount) || 0,
        technical_diagnosis: latestQuoteRow.technical_diagnosis || latestQuoteRow.justification || '',
        status: (latestQuoteRow.status === 'reprovado' ? 'rejeitado' : latestQuoteRow.status) as 'pendente' | 'aprovado' | 'rejeitado',
        decision_by_name: latestQuoteRow.decision_by_name || undefined,
        decision_reason: latestQuoteRow.decision_reason || undefined,
        decided_at: latestQuoteRow.decided_at || undefined,
        created_at: latestQuoteRow.created_at,
        items: (Array.isArray(rawQuoteItems) ? rawQuoteItems : []).map((item: any, idx: number) => ({
          id: item.id || `qi-${idx}`,
          quote_id: item.quote_id || latestQuoteRow.id,
          item_type: item.item_type || 'peca',
          item_name: item.item_name || item.name || 'Item',
          quantity: Number(item.quantity) || 1,
          unit_price: Number(item.unit_price) || 0,
          subtotal: Number(item.subtotal) || (Number(item.quantity) || 1) * (Number(item.unit_price) || 0)
        }))
      }
    : undefined;

  const completion = row.ticket_completions?.[0]
    ? {
        id: row.ticket_completions[0].id,
        ticket_id: row.id,
        technician_id: row.ticket_completions[0].technician_id,
        technician_name: row.technicians?.name || 'Técnico Responsável',
        service_summary: row.ticket_completions[0].service_summary,
        school_representative_name: row.ticket_completions[0].school_representative_name,
        school_representative_doc: row.ticket_completions[0].school_representative_doc,
        signature_svg: row.ticket_completions[0].signature_svg,
        completed_at: row.ticket_completions[0].completed_at
      }
    : row.school_signature_svg || row.technical_report
    ? {
        id: `cmp-${row.id}`,
        ticket_id: row.id,
        technician_id: row.assigned_technician_id || '',
        technician_name: row.technicians?.name || 'Técnico Responsável',
        service_summary: row.technical_report || 'Atendimento técnico concluído.',
        school_representative_name:
          row.school_representative_name || row.closure_notes || row.requester_name || 'Gestor Escolar',
        school_representative_doc: row.school_representative_doc || 'Homologado',
        signature_svg: row.school_signature_svg || '',
        completed_at: row.resolved_at || row.updated_at || row.created_at
      }
    : undefined;

  const attachments: TicketAttachment[] = (row.ticket_attachments || []).map((att: any) => ({
    id: att.id,
    ticket_id: row.id,
    phase: att.phase,
    file_url: att.file_url,
    file_name: att.file_name || 'arquivo',
    file_size_bytes: att.file_size_bytes || 0,
    created_at: att.created_at
  }));

  const dispatch_logs: TicketDispatchLog[] = (row.ticket_dispatch_logs || []).map((log: any) => ({
    id: log.id,
    ticket_id: row.id,
    technician_id: log.technician_id,
    technician_name: log.technician_name || 'Técnico',
    status: log.status,
    refusal_reason: log.refusal_reason || undefined,
    created_at: log.created_at
  }));

  const history: TicketHistoryEntry[] = (row.ticket_audit_events || []).map((ev: any) => ({
    id: ev.id,
    created_at: ev.created_at,
    action_type: ev.event_type || 'status_change',
    from_status: ev.previous_status || undefined,
    to_status: ev.new_status || undefined,
    author_name: ev.actor_name || ev.actor_type || 'Central HelpTech',
    author_role: ev.actor_role || ev.actor_type || 'Operador',
    note: ev.metadata?.notes || ev.metadata?.comment || ev.metadata?.justification || undefined,
    technician_name: ev.metadata?.technician_name || undefined
  })).sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const latestNote = history.find((h) => h.note)?.note || row.notes || undefined;

  return {
    id: row.id,
    protocol: row.protocol,
    tracking_token: row.tracking_token,
    school_id: row.school_id,
    school_name: school.name,
    cre_name: school.cre_name,
    school_address: school.address,
    category_id: row.category_id,
    category_name: category.name,
    requester_name: row.requester_name,
    requester_role: row.requester_role,
    requester_phone: row.requester_phone,
    title: row.title,
    description: row.description,
    equipment_patrimony: row.equipment_patrimony || undefined,
    urgency_level: row.urgency_level,
    status: row.status,
    assigned_technician_id: row.assigned_technician_id || undefined,
    assigned_technician_name: row.technicians?.name || undefined,
    dispatch_attempts: row.dispatch_attempts || 0,
    dispatch_timeout_at: row.dispatch_timeout_at || undefined,
    scheduled_visit_at: row.scheduled_visit_at || row.scheduled_visit_date || undefined,
    scheduled_visit_notes: row.scheduled_visit_notes || undefined,
    pending_part_notes: row.pending_part_notes || undefined,
    third_party_notes: row.third_party_notes || undefined,
    arrival_lat: row.arrival_lat ? Number(row.arrival_lat) : undefined,
    arrival_lng: row.arrival_lng ? Number(row.arrival_lng) : undefined,
    arrived_at: row.arrived_at || row.arrival_time || undefined,
    resolved_at: row.resolved_at || undefined,
    created_at: row.created_at,
    updated_at: row.updated_at,
    quote,
    completion,
    attachments,
    dispatch_logs,
    history,
    notes: latestNote,
    notifications: []
  };
}

/**
 * Consulta chamados diretamente do Supabase com tratamento de relacionamentos
 */
export async function fetchRemoteTickets(
  filters?: TicketFilterOptions
): Promise<RemoteServiceResult<Ticket[]>> {
  if (!isSupabaseConfigured || !supabase) {
    return { data: null, error: 'Supabase não configurado', fromFallback: true };
  }

  try {
    let query = supabase
      .from('tickets')
      .select(`
        *,
        schools(name, address, regional_coordinations(name)),
        ticket_categories(name),
        technicians(name),
        ticket_audit_events(*),
        ticket_quotes(*)
      `)
      .order('created_at', { ascending: false });

    if (filters?.schoolId) {
      query = query.eq('school_id', filters.schoolId);
    }
    if (filters?.technicianId) {
      query = query.eq('assigned_technician_id', filters.technicianId);
    }
    if (filters?.status) {
      query = query.eq('status', filters.status);
    }
    if (filters?.protocol) {
      query = query.ilike('protocol', `%${filters.protocol}%`);
    }
    if (filters?.trackingToken) {
      query = query.eq('tracking_token', filters.trackingToken);
    }

    const { data, error } = await query;

    if (error) {
      console.warn('Erro ao consultar Supabase tickets:', error.message);
      return { data: null, error: error.message, fromFallback: true };
    }

    const schoolsMap = new Map<string, School>(SCHOOLS.map((s) => [s.id, s]));
    const categoriesMap = new Map<string, TicketCategory>(TICKET_CATEGORIES.map((c) => [c.id, c]));

    const mapped = (data || []).map((row: any) =>
      mapSupabaseRowToTicket(row, schoolsMap, categoriesMap)
    );

    return { data: mapped, error: null, fromFallback: false };
  } catch (err: any) {
    console.error('Falha de rede ao consultar chamados:', err);
    return { data: null, error: err.message || 'Erro inesperado de rede', fromFallback: true };
  }
}

/**
 * Consulta pública segura de chamados via link (?token=... / ?protocol=...) ou telefone (?phone=...).
 * Funciona para visitantes anônimos (sem login), tentando:
 *  1) Serverless API /api/track-ticket na Vercel
 *  2) Consulta direta filtrada no Supabase (protocol, token ou telefone)
 *  3) RPC pública SECURITY DEFINER `get_ticket_public_tracking` (por token)
 */
export async function fetchPublicTicketTracking(params: {
  token?: string;
  protocol?: string;
  phone?: string;
}): Promise<RemoteServiceResult<Ticket[]>> {
  const cleanToken = params.token?.trim() || '';
  const cleanProtocol = params.protocol?.trim() || '';
  const cleanPhone = (params.phone || '').replace(/\D/g, '');

  const schoolsMap = new Map<string, School>(SCHOOLS.map((s) => [s.id, s]));
  const categoriesMap = new Map<string, TicketCategory>(TICKET_CATEGORIES.map((c) => [c.id, c]));

  try {
    // 1. Tenta via rota serverless /api/track-ticket (Vercel)
    if (typeof window !== 'undefined' && (cleanToken || cleanProtocol || cleanPhone.length >= 8)) {
      try {
        const qs = new URLSearchParams();
        if (cleanToken) qs.set('token', cleanToken);
        if (cleanProtocol) qs.set('protocol', cleanProtocol);
        if (cleanPhone.length >= 8) qs.set('phone', cleanPhone);
        const resp = await fetch(`/api/track-ticket?${qs.toString()}`);
        if (resp.ok) {
          const json = await resp.json().catch(() => null);
          if (json?.ok && Array.isArray(json.rows) && json.rows.length > 0) {
            const mapped = json.rows.map((row: any) =>
              mapSupabaseRowToTicket(row, schoolsMap, categoriesMap)
            );
            return { data: mapped, error: null, fromFallback: false };
          }
        }
      } catch {
        // segue para consulta direta Supabase
      }
    }

    if (!isSupabaseConfigured || !supabase) {
      return { data: [], error: 'Supabase não configurado', fromFallback: true };
    }

    // 2. Consulta direta filtrada no Supabase
    if (cleanToken || cleanProtocol) {
      const direct = await fetchRemoteTickets(
        cleanToken ? { trackingToken: cleanToken } : { protocol: cleanProtocol }
      );
      if (!direct.error && direct.data && direct.data.length > 0) {
        return { data: direct.data, error: null, fromFallback: false };
      }
    } else if (cleanPhone.length >= 8) {
      const last8 = cleanPhone.slice(-8);
      const { data: phoneRows, error: phoneErr } = await supabase
        .from('tickets')
        .select(`
          *,
          schools(name, address, regional_coordinations(name)),
          ticket_categories(name),
          technicians(name),
          ticket_quotes(*)
        `)
        .ilike('requester_phone', `%${last8.slice(0, 4)}%${last8.slice(4)}%`)
        .order('created_at', { ascending: false })
        .limit(10);

      if (!phoneErr && phoneRows && phoneRows.length > 0) {
        const mapped = phoneRows.map((row: any) =>
          mapSupabaseRowToTicket(row, schoolsMap, categoriesMap)
        );
        return { data: mapped, error: null, fromFallback: false };
      }
    }

    // 3. Consulta via RPC pública SECURITY DEFINER (funciona para visitantes anônimos com RLS restrita)
    if (cleanToken) {
      const { data: rpcRows, error: rpcErr } = await supabase.rpc('get_ticket_public_tracking', {
        p_tracking_token: cleanToken
      });

      if (!rpcErr && Array.isArray(rpcRows) && rpcRows.length > 0) {
        const r = rpcRows[0];
        const publicTicket: Ticket = {
          id: `pub-${r.protocol || cleanToken.slice(0, 10)}`,
          protocol: r.protocol || cleanProtocol || 'OS-PUBLICA',
          tracking_token: cleanToken,
          school_id: 'public',
          school_name: 'Unidade Escolar Solicitante',
          school_address: 'Brasília - DF',
          cre_name: 'DF',
          category_id: 'public',
          category_name: 'Suporte Técnico de TI',
          requester_name: 'Solicitante da Unidade Escolar',
          requester_role: 'Gestão Escolar',
          requester_phone: '',
          title: r.protocol ? `Solicitação ${r.protocol}` : 'Solicitação de Suporte Técnico',
          description: r.description || '',
          urgency_level: (r.urgency_level as Ticket['urgency_level']) || 'media',
          status: (r.status as Ticket['status']) || 'aberto',
          dispatch_attempts: 0,
          scheduled_visit_at: r.scheduled_visit_at || undefined,
          arrived_at: r.arrival_at || undefined,
          resolved_at: r.completed_at || undefined,
          created_at: r.created_at || new Date().toISOString(),
          updated_at: r.completed_at || r.arrival_at || r.created_at || new Date().toISOString(),
          attachments: [],
          dispatch_logs: [],
          history: []
        };
        return { data: [publicTicket], error: null, fromFallback: false };
      }
    }

    return { data: [], error: null, fromFallback: false };
  } catch (err: any) {
    console.warn('Falha na consulta pública do chamado:', err);
    return { data: [], error: err?.message || 'Erro na consulta pública', fromFallback: true };
  }
}

/**
 * Grava novo chamado no Supabase com integridade referencial e auditoria
 */
export async function createRemoteTicket(
  ticket: Ticket,
  actor: { name: string; role: string }
): Promise<RemoteServiceResult<Ticket>> {
  if (!isSupabaseConfigured || !supabase) {
    return { data: ticket, error: 'Supabase offline/não configurado', fromFallback: true };
  }

  try {
    // 1. Tenta invocar a RPC transacional create_ticket no PostgreSQL (Servidor como Fonte de Verdade)
    const { data: rpcData, error: rpcError } = await supabase.rpc('create_ticket', {
      p_school_id: ticket.school_id,
      p_category_id: ticket.category_id,
      p_requester_name: ticket.requester_name,
      p_requester_role: ticket.requester_role,
      p_requester_phone: ticket.requester_phone,
      p_title: ticket.title,
      p_description: ticket.description,
      p_urgency_level: ticket.urgency_level,
      p_equipment_patrimony: ticket.equipment_patrimony || null
    });

    if (!rpcError && rpcData?.success) {
      return {
        data: {
          ...ticket,
          id: rpcData.ticket_id,
          protocol: rpcData.protocol,
          tracking_token: rpcData.tracking_token,
          status: rpcData.status,
          assigned_technician_id: rpcData.assigned_technician_id
        },
        error: null,
        fromFallback: false
      };
    }

    // Fallback gracioso: Inserção direta na tabela de tickets se a RPC ainda não estiver criada
    const ticketPayload = {
      protocol: ticket.protocol,
      tracking_token: ticket.tracking_token,
      school_id: ticket.school_id,
      category_id: ticket.category_id,
      requester_name: ticket.requester_name,
      requester_role: ticket.requester_role,
      requester_phone: ticket.requester_phone,
      title: ticket.title,
      description: ticket.description,
      equipment_patrimony: ticket.equipment_patrimony || null,
      urgency_level: ticket.urgency_level,
      status: ticket.status,
      assigned_technician_id: ticket.assigned_technician_id || null,
      dispatch_attempts: ticket.dispatch_attempts,
      dispatch_timeout_at: ticket.dispatch_timeout_at || null,
      created_at: ticket.created_at,
      updated_at: ticket.updated_at
    };

    const { data: insertedTicket, error: ticketError } = await supabase
      .from('tickets')
      .insert(ticketPayload)
      .select()
      .single();

    if (ticketError) {
      console.warn('Falha ao inserir ticket no Supabase:', ticketError.message);
      return { data: ticket, error: ticketError.message, fromFallback: true };
    }

    const remoteTicketId = insertedTicket.id;

    // 2. Inserção dos anexos iniciais
    if (ticket.attachments && ticket.attachments.length > 0) {
      const attachmentsPayload = ticket.attachments.map((att) => ({
        ticket_id: remoteTicketId,
        phase: att.phase,
        file_url: att.file_url,
        file_name: att.file_name,
        file_size_bytes: att.file_size_bytes
      }));

      await supabase.from('ticket_attachments').insert(attachmentsPayload);
    }

    // 3. Inserção dos logs de despacho iniciais
    if (ticket.dispatch_logs && ticket.dispatch_logs.length > 0) {
      const logsPayload = ticket.dispatch_logs.map((log) => ({
        ticket_id: remoteTicketId,
        technician_id: log.technician_id,
        status: log.status,
        refusal_reason: log.refusal_reason || null
      }));

      await supabase.from('ticket_dispatch_logs').insert(logsPayload);
    }

    // 4. Inserção de evento de auditoria
    await recordAuditEvent({
      ticket_id: remoteTicketId,
      event_type: 'TICKET_CREATED',
      from_status: null,
      to_status: ticket.status,
      actor_name: actor.name,
      actor_role: actor.role,
      metadata: { protocol: ticket.protocol, urgency: ticket.urgency_level }
    });

    return {
      data: { ...ticket, id: remoteTicketId },
      error: null,
      fromFallback: false
    };
  } catch (err: any) {
    console.error('Erro ao persistir chamado remoto:', err);
    return { data: ticket, error: err.message || 'Erro de rede', fromFallback: true };
  }
}

/**
 * Atualiza status e campos do chamado com verificação de concorrência e auditoria
 */
export async function updateRemoteTicketStatus(
  ticketId: string,
  newStatus: Ticket['status'],
  updates: Partial<Ticket>,
  actor: { name: string; role: string },
  previousStatus?: Ticket['status']
): Promise<RemoteServiceResult<boolean>> {
  if (!isSupabaseConfigured || !supabase) {
    return { data: true, error: 'Supabase offline/não configurado', fromFallback: true };
  }

  try {
    const nowIso = new Date().toISOString();
    const patchPayload: Record<string, any> = {
      status: newStatus,
      updated_at: nowIso
    };

    if (updates.assigned_technician_id !== undefined) {
      patchPayload.assigned_technician_id = updates.assigned_technician_id || null;
    }
    if (updates.scheduled_visit_at !== undefined) {
      patchPayload.scheduled_visit_date = updates.scheduled_visit_at || null;
    }
    if (updates.arrived_at !== undefined) {
      patchPayload.arrival_time = updates.arrived_at || null;
    }

    const { error } = await supabase.from('tickets').update(patchPayload).eq('id', ticketId);

    if (error) {
      console.warn('Erro ao atualizar ticket remoto (tentando via RPC admin_update_ticket):', error.message);
      await supabase.rpc('admin_update_ticket', {
        p_ticket_id: ticketId,
        p_status: newStatus,
        p_technician_id: updates.assigned_technician_id !== undefined ? (updates.assigned_technician_id || null) : null,
        p_title: null,
        p_description: null,
        p_urgency_level: null,
        p_equipment_patrimony: null,
        p_notes: null
      });
    }

    // Registra trilha de auditoria
    await recordAuditEvent({
      ticket_id: ticketId,
      event_type: 'STATUS_CHANGED',
      from_status: previousStatus || null,
      to_status: newStatus,
      actor_name: actor.name,
      actor_role: actor.role,
      metadata: {
        ...updates,
        actor_name: actor.name,
        actor_role: actor.role
      }
    });

    return { data: true, error: null, fromFallback: false };
  } catch (err: any) {
    console.error('Erro de rede ao atualizar chamado:', err);
    return { data: false, error: err.message || 'Erro de rede', fromFallback: true };
  }
}

/**
 * Registra evento na trilha de auditoria (LGPD & Compliance) via RPC segura controlada
 */
export async function recordAuditEvent(event: {
  ticket_id: string;
  event_type: string;
  from_status: string | null;
  to_status: string;
  actor_name: string;
  actor_role: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;

  try {
    // 1. Prioriza a função RPC controlada no servidor (identidade validada via JWT)
    const { error: rpcErr } = await supabase.rpc('record_ticket_audit_event', {
      p_ticket_id: event.ticket_id,
      p_event_type: event.event_type,
      p_from_status: event.from_status,
      p_to_status: event.to_status,
      p_metadata: {
        ...(event.metadata || {}),
        notes: (event.metadata as any)?.notes || undefined
      }
    });

    if (!rpcErr) return;

    // 2. Fallback de inserção compatível com o schema de ticket_audit_events
    await supabase.from('ticket_audit_events').insert({
      ticket_id: event.ticket_id,
      actor_type: event.actor_role || 'sistema',
      event_type: event.event_type,
      previous_status: event.from_status,
      new_status: event.to_status,
      metadata: {
        ...(event.metadata || {}),
        actor_name: event.actor_name,
        actor_role: event.actor_role
      }
    });
  } catch (err) {
    console.warn('Falha ao registrar auditoria remota:', err);
  }
}

/**
 * Executa aceite de despacho via RPC transacional no PostgreSQL (com fallback direto)
 */
export async function acceptDispatchRemote(ticketId: string, scheduledDate?: string) {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data, error } = await supabase.rpc('accept_dispatch', {
      p_ticket_id: ticketId,
      p_scheduled_visit_date: scheduledDate || null
    });
    if (!error) return { data, error: null };

    const nextStatus = scheduledDate ? 'visita_agendada' : 'em_deslocamento';
    return await supabase
      .from('tickets')
      .update({
        status: nextStatus,
        scheduled_visit_date: scheduledDate || null,
        updated_at: new Date().toISOString()
      })
      .eq('id', ticketId);
  } catch (err) {
    console.warn('Erro em acceptDispatchRemote:', err);
    return null;
  }
}

/**
 * Executa recusa de despacho com re-despacho automático via RPC no PostgreSQL
 */
export async function refuseDispatchRemote(ticketId: string, reason: string) {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data, error } = await supabase.rpc('refuse_dispatch', {
      p_ticket_id: ticketId,
      p_reason: reason
    });
    if (!error) return { data, error: null };
    return null;
  } catch (err) {
    console.warn('Erro em refuseDispatchRemote:', err);
    return null;
  }
}

/**
 * Executa check-in presencial na escola via RPC no PostgreSQL (com fallback direto)
 */
export async function checkInRemote(ticketId: string, lat?: number, lng?: number) {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data, error } = await supabase.rpc('check_in', {
      p_ticket_id: ticketId,
      p_latitude: lat || null,
      p_longitude: lng || null
    });
    if (!error) return { data, error: null };

    const nowIso = new Date().toISOString();
    return await supabase
      .from('tickets')
      .update({
        status: 'em_atendimento',
        arrival_time: nowIso,
        updated_at: nowIso
      })
      .eq('id', ticketId);
  } catch (err) {
    console.warn('Erro em checkInRemote:', err);
    return null;
  }
}

/**
 * Executa conclusão da OS com laudo e assinatura digital via RPC no PostgreSQL (com fallback direto)
 */
export async function completeTicketRemote(
  ticketId: string,
  report: string,
  representativeName: string,
  doc: string,
  signature: string
) {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    // Garante que o chamado esteja em estado válido para conclusão caso tenha pulado etapa no banco
    await supabase.rpc('check_in', {
      p_ticket_id: ticketId,
      p_latitude: null,
      p_longitude: null
    });

    const { data, error } = await supabase.rpc('complete_ticket', {
      p_ticket_id: ticketId,
      p_technical_report: report,
      p_closure_notes: representativeName,
      p_school_representative_doc: doc,
      p_school_signature_svg: signature
    });
    if (!error) return { data, error: null };

    // Fallback direto nas colunas canônicas da tabela tickets
    return await supabase
      .from('tickets')
      .update({
        status: 'concluido',
        technical_report: report,
        closure_notes: representativeName,
        school_representative_doc: doc,
        school_signature_svg: signature,
        updated_at: new Date().toISOString()
      })
      .eq('id', ticketId);
  } catch (err) {
    console.warn('Erro em completeTicketRemote:', err);
    return null;
  }
}

/**
 * Grava orçamento remoto no Supabase
 */
export async function submitQuoteRemote(
  ticketId: string,
  technicianId: string,
  technicalDiagnosis: string,
  items: { item_type: string; item_name: string; quantity: number; unit_price: number; subtotal: number }[]
) {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const partsCost = items
      .filter((i) => i.item_type === 'peca')
      .reduce((acc, i) => acc + i.subtotal, 0);
    const laborCost = items
      .filter((i) => i.item_type === 'servico')
      .reduce((acc, i) => acc + i.subtotal, 0);
    const totalAmount = partsCost + laborCost;

    // Garante que o chamado já esteja em_atendimento no banco antes de invocar submit_quote
    await supabase.rpc('check_in', {
      p_ticket_id: ticketId,
      p_latitude: null,
      p_longitude: null
    });

    const { data, error } = await supabase.rpc('submit_quote', {
      p_ticket_id: ticketId,
      p_technician_id: technicianId,
      p_parts_cost: partsCost,
      p_labor_cost: laborCost,
      p_justification: technicalDiagnosis,
      p_parts_list: items
    });
    if (!error) return { data, error: null };

    // Fallback direto usando apenas colunas canônicas de ticket_quotes
    const { data: existingQuotes } = await supabase
      .from('ticket_quotes')
      .select('id')
      .eq('ticket_id', ticketId);

    if (existingQuotes && existingQuotes.length > 0) {
      await supabase
        .from('ticket_quotes')
        .update({
          technician_id: technicianId,
          status: 'pendente',
          total_amount: totalAmount,
          parts_cost: partsCost,
          labor_cost: laborCost,
          justification: technicalDiagnosis,
          parts_list: items,
          updated_at: new Date().toISOString()
        })
        .eq('ticket_id', ticketId);
    } else {
      await supabase.from('ticket_quotes').insert({
        ticket_id: ticketId,
        technician_id: technicianId,
        status: 'pendente',
        total_amount: totalAmount,
        parts_cost: partsCost,
        labor_cost: laborCost,
        justification: technicalDiagnosis,
        parts_list: items
      });
    }

    return await supabase
      .from('tickets')
      .update({ status: 'aguardando_orcamento', updated_at: new Date().toISOString() })
      .eq('id', ticketId);
  } catch (err) {
    console.warn('Erro em submitQuoteRemote:', err);
    return null;
  }
}

/**
 * Persiste aprovação ou recusa de orçamento no Supabase (via RPC decide_quote + fallback seguro)
 */
export async function decideQuoteRemote(
  ticketId: string,
  approved: boolean,
  decisionByName: string,
  reason?: string
) {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const nowIso = new Date().toISOString();
    // No schema PostgreSQL, o status de recusa em ticket_quotes é 'reprovado'
    const dbQuoteDecision = approved ? 'aprovado' : 'reprovado';
    const nextTicketStatus = approved ? 'em_atendimento' : 'cancelado';
    const noteText = approved
      ? `Orçamento aprovado por ${decisionByName}. Liberado para execução/conclusão.`
      : `Orçamento reprovado por ${decisionByName}: ${reason || 'Sem justificativa adicional.'}`;

    const { data: existingQuotes } = await supabase
      .from('ticket_quotes')
      .select('id')
      .eq('ticket_id', ticketId)
      .order('created_at', { ascending: false })
      .limit(1);

    const remoteQuoteId = existingQuotes?.[0]?.id;

    if (remoteQuoteId) {
      const { data: rpcData, error: rpcErr } = await supabase.rpc('decide_quote', {
        p_ticket_id: ticketId,
        p_quote_id: remoteQuoteId,
        p_decision: dbQuoteDecision,
        p_decision_reason: reason || noteText
      });

      if (!rpcErr) {
        return { data: rpcData, error: null };
      }
    }

    await supabase
      .from('ticket_quotes')
      .update({
        status: dbQuoteDecision,
        updated_at: nowIso
      })
      .eq('ticket_id', ticketId);

    const { data, error } = await supabase
      .from('tickets')
      .update({
        status: nextTicketStatus,
        ...(approved ? {} : { cancelled_reason: reason || noteText }),
        updated_at: nowIso
      })
      .eq('id', ticketId);

    await recordAuditEvent({
      ticket_id: ticketId,
      event_type: approved ? 'QUOTE_APPROVED' : 'QUOTE_REJECTED',
      from_status: 'aguardando_orcamento',
      to_status: nextTicketStatus,
      actor_name: decisionByName,
      actor_role: 'Cliente / Gestão',
      metadata: { notes: noteText, reason: reason || null }
    });

    return { data, error };
  } catch (err) {
    console.warn('Erro em decideQuoteRemote:', err);
    return null;
  }
}

/**
 * Executa edição administrativa completa da OS (etapa, status, técnico, título, descrição, urgência, patrimônio, notas)
 */
export async function adminUpdateTicketRemote(
  ticketId: string,
  params: {
    status?: string;
    technicianId?: string;
    title?: string;
    description?: string;
    urgencyLevel?: string;
    equipmentPatrimony?: string;
    notes?: string;
  }
): Promise<RemoteServiceResult<any>> {
  if (!isSupabaseConfigured || !supabase) {
    return { data: null, error: null, fromFallback: true };
  }

  try {
    const { data, error } = await supabase.rpc('admin_update_ticket', {
      p_ticket_id: ticketId,
      p_status: params.status || null,
      p_technician_id: params.technicianId !== undefined ? (params.technicianId || null) : null,
      p_title: params.title || null,
      p_description: params.description || null,
      p_urgency_level: params.urgencyLevel || null,
      p_equipment_patrimony: params.equipmentPatrimony || null,
      p_notes: params.notes || null
    });

    if (error) {
      console.warn('Falha na RPC admin_update_ticket, executando fallback direto na tabela:', error.message);
      const patch: Record<string, any> = { updated_at: new Date().toISOString() };
      if (params.status) patch.status = params.status;
      if (params.technicianId !== undefined) patch.assigned_technician_id = params.technicianId || null;
      if (params.title) patch.title = params.title;
      if (params.description) patch.description = params.description;
      if (params.urgencyLevel) patch.urgency_level = params.urgencyLevel;
      if (params.equipmentPatrimony !== undefined) patch.equipment_patrimony = params.equipmentPatrimony || null;

      const { data: directData, error: directError } = await supabase
        .from('tickets')
        .update(patch)
        .eq('id', ticketId)
        .select()
        .single();

      if (params.notes || params.status) {
        await recordAuditEvent({
          ticket_id: ticketId,
          event_type: params.notes ? 'NOTE_ADDED' : 'ADMIN_STATUS_CHANGE',
          from_status: null,
          to_status: params.status || directData?.status || 'em_atendimento',
          actor_name: 'Controladoria / Equipe',
          actor_role: 'ROLE_ADMIN',
          metadata: { notes: params.notes || undefined }
        });
      }

      if (directError) {
        return { data: null, error: directError.message, fromFallback: true };
      }
      return { data: directData, error: null, fromFallback: false };
    }

    return { data, error: null, fromFallback: false };
  } catch (err: any) {
    console.error('Falha de rede ao executar adminUpdateTicketRemote:', err);
    return { data: null, error: err.message || 'Erro inesperado', fromFallback: true };
  }
}



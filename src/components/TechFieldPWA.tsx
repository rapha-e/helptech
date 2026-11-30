import React, { useState, useEffect } from 'react';
import { toast } from '../lib/toast';
import type { Technician, Ticket, School } from '../data/seedData';
import type { QuoteSubmissionData, TicketCompletionData } from '../lib/schemas';
import { SignaturePad } from './SignaturePad';
import {
  Smartphone,
  Navigation,
  Clock,
  CheckCircle2,
  XCircle,
  MapPin,
  Building2,
  Phone,
  FileSpreadsheet,
  Plus,
  Trash2,
  Wrench,
  AlertCircle,
  ShieldAlert,
  Send,
  Eye,
  Calendar,
  Package,
  ExternalLink,
  MessageSquare,
  Wifi,
  WifiOff,
  RefreshCw,
  QrCode
} from 'lucide-react';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { useOfflineStatus, flushOfflineQueue } from '../lib/offlineQueue';
import {
  acceptDispatchRemote,
  refuseDispatchRemote,
  checkInRemote,
  completeTicketRemote
} from '../lib/ticketService';

const triggerHapticFeedback = (pattern: number | number[] = [80]) => {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignora falhas em dispositivos ou navegadores sem suporte
    }
  }
};

interface TechFieldPWAProps {
  technicians: Technician[];
  tickets: Ticket[];
  schools: School[];
  onAcceptTicket: (ticketId: string, techId: string) => void;
  onRefuseTicket: (ticketId: string, techId: string, reason: string) => void;
  onCheckIn: (
    ticketId: string,
    techId: string,
    lat: number,
    lng: number
  ) => { success: boolean; distanceKm: number; message: string };
  onSubmitQuote: (ticketId: string, techId: string, data: QuoteSubmissionData) => void;
  onDecideQuote?: (ticketId: string, approved: boolean, name: string, reason?: string) => void;
  onCompleteTicket: (ticketId: string, techId: string, data: TicketCompletionData) => boolean | void;
  onScheduleVisit?: (ticketId: string, scheduledAt: string, notes: string) => void;
  onSetWaitingParts?: (ticketId: string, partNotes: string) => void;
  onSetWaitingThirdParty?: (ticketId: string, thirdPartyNotes: string) => void;
  onResumeService?: (ticketId: string) => void;
  onAddTicketNote?: (ticketId: string, note: string, authorName?: string, authorRole?: string) => void;
  onViewOS: (ticket: Ticket) => void;
}

const parseCurrencyInput = (val: string): number => {
  if (!val) return 0;
  const clean = val.replace(/[^\d.,]/g, '');
  if (!clean) return 0;
  if (clean.includes(',') && clean.includes('.')) {
    return parseFloat(clean.replace(/\./g, '').replace(',', '.')) || 0;
  }
  if (clean.includes(',')) {
    return parseFloat(clean.replace(',', '.')) || 0;
  }
  return parseFloat(clean) || 0;
};

const formatCurrencyBRL = (val: number): string => {
  return (val || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
};

const formatBRLAmount = (val: number): string => {
  if (!val || val <= 0) return '';
  return val.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
};

export const TechFieldPWA: React.FC<TechFieldPWAProps> = ({
  technicians,
  tickets,
  schools,
  onAcceptTicket,
  onRefuseTicket,
  onCheckIn,
  onSubmitQuote,
  onDecideQuote,
  onCompleteTicket,
  onScheduleVisit,
  onSetWaitingParts,
  onSetWaitingThirdParty,
  onResumeService,
  onAddTicketNote,
  onViewOS
}) => {
  const [selectedTechId, setSelectedTechId] = useState<string>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlTechId = params.get('techId');
      if (urlTechId && technicians.some((t) => t.id === urlTechId)) {
        return urlTechId;
      }
      const urlTicketId = params.get('ticketId');
      if (urlTicketId) {
        const matchedTkt = tickets.find((t) => t.id === urlTicketId);
        if (matchedTkt?.assigned_technician_id) {
          return matchedTkt.assigned_technician_id;
        }
      }
      const rawProfile = localStorage.getItem('helptech_auth_profile_v2');
      if (rawProfile) {
        const parsed = JSON.parse(rawProfile);
        if (parsed.technicianId && technicians.some((t) => t.id === parsed.technicianId)) {
          return parsed.technicianId;
        }
        if (parsed.email) {
          const byEmail = technicians.find(
            (t) => t.email?.toLowerCase() === parsed.email.toLowerCase()
          );
          if (byEmail) return byEmail.id;
        }
      }
    } catch {
      // ignora erro de leitura
    }
    const techWithActive = technicians.find((tc) =>
      tickets.some((t) => t.assigned_technician_id === tc.id && t.status !== 'concluido' && t.status !== 'cancelado')
    );
    return techWithActive?.id || technicians[0]?.id || '';
  });
  const [refusalReason, setRefusalReason] = useState<string>('');
  const [refusalModalTicketId, setRefusalModalTicketId] = useState<string | null>(null);
  const [techNoteInputs, setTechNoteInputs] = useState<Record<string, string>>({});
  const [rejectQuoteModalTicket, setRejectQuoteModalTicket] = useState<Ticket | null>(null);
  const [rejectQuoteReason, setRejectQuoteReason] = useState<string>('Orçamento não autorizado pelo cliente.');

  // Sincroniza o técnico selecionado quando a lista remota carrega e o ID anterior não existir
  useEffect(() => {
    if (technicians.length === 0) return;
    const timer = window.setTimeout(() => {
      try {
        const params = new URLSearchParams(window.location.search);
        const urlTechId = params.get('techId');
        if (urlTechId && technicians.some((t) => t.id === urlTechId) && selectedTechId !== urlTechId) {
          setSelectedTechId(urlTechId);
          return;
        }
      } catch {
        // ignora
      }
      if (!selectedTechId || !technicians.some((t) => t.id === selectedTechId)) {
        const techWithActive = technicians.find((tc) =>
          tickets.some((t) => t.assigned_technician_id === tc.id && t.status !== 'concluido' && t.status !== 'cancelado')
        );
        setSelectedTechId(techWithActive?.id || technicians[0].id);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [technicians, tickets, selectedTechId]);

  // Agendamento de visita
  const [scheduleModalTicketId, setScheduleModalTicketId] = useState<string | null>(null);
  const [scheduleDateTime, setScheduleDateTime] = useState('');
  const [scheduleNotes, setScheduleNotes] = useState('');

  // Aguardando peça
  const [partsModalTicketId, setPartsModalTicketId] = useState<string | null>(null);
  const [partNotes, setPartNotes] = useState('');

  // Aguardando terceiro
  const [thirdPartyModalTicketId, setThirdPartyModalTicketId] = useState<string | null>(null);
  const [thirdPartyNotes, setThirdPartyNotes] = useState('');

  // Orçamento
  const [quoteTicketId, setQuoteTicketId] = useState<string | null>(null);
  const [quoteDiagnosis, setQuoteDiagnosis] = useState('');
  const [quoteItems, setQuoteItems] = useState<
    {
      item_type: 'peca' | 'servico';
      item_name: string;
      quantity: number;
      unit_price: number;
      raw_price_str?: string;
    }[]
  >([{ item_type: 'peca', item_name: '', quantity: 1, unit_price: 0, raw_price_str: '' }]);
  const [showScanner, setShowScanner] = useState(false);
  const [scanTargetQuoteIndex, setScanTargetQuoteIndex] = useState<number | null>(null);

  // Conclusão
  const [completionTicketId, setCompletionTicketId] = useState<string | null>(null);
  const [serviceSummary, setServiceSummary] = useState('');
  const [schoolRepName, setSchoolRepName] = useState('');
  const [schoolRepDoc, setSchoolRepDoc] = useState('');
  const [signatureSvg, setSignatureSvg] = useState('');

  // Notificação de feedback de check-in
  const [checkInFeedback, setCheckInFeedback] = useState<{
    ticketId: string;
    msg: string;
    dist: number;
  } | null>(null);

  // Aba ativa de visualização do técnico
  const [techTab, setTechTab] = useState<'ativos' | 'aguardando' | 'concluidos' | 'cancelados'>('ativos');
  // Chamado selecionado para visualizar a linha do tempo completa de andamento
  const [timelineTicket, setTimelineTicket] = useState<Ticket | null>(null);

  // Monitoramento de conexão e fila offline
  const { isOnline, pendingCount, isFlushing, setIsFlushing, refreshQueue } = useOfflineStatus();

  const handleOpenWhatsApp = (phone: string, protocol: string, schoolName: string, requesterName: string) => {
    const cleanPhone = phone.replace(/\D/g, '');
    const fullPhone = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;
    const text = encodeURIComponent(
      `Olá ${requesterName}! Sou o técnico HelpTech responsável pelo atendimento do chamado ${protocol} na ${schoolName}. Gostaria de alinhar detalhes com você.`
    );
    window.open(`https://wa.me/${fullPhone}?text=${text}`, '_blank');
  };

  const handleSendQuoteWhatsApp = (
    phone: string,
    protocol: string,
    schoolName: string,
    requesterName: string,
    diagnosis: string,
    items: { item_name: string; quantity: number; unit_price: number }[],
    totalAmount: number
  ) => {
    const cleanPhone = phone.replace(/\D/g, '');
    const fullPhone = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;
    const approvalLink = `${window.location.origin}/?protocol=${encodeURIComponent(protocol)}`;
    const itemsText = items
      .map(
        (it) =>
          `• ${it.quantity}x ${it.item_name}: ${formatCurrencyBRL(
            (it.quantity || 1) * (it.unit_price || 0)
          )}`
      )
      .join('\n');

    const msg = [
      `Olá *${requesterName}* (${schoolName})!`,
      `Segue o orçamento técnico referente à Ordem de Serviço *${protocol}* (HELP TECH INFO):`,
      ``,
      `*Diagnóstico Técnico:* ${diagnosis}`,
      ``,
      `*Itens do Orçamento:*`,
      itemsText,
      `*VALOR TOTAL:* *${formatCurrencyBRL(totalAmount)}*`,
      ``,
      `👉 *Para aprovar ou analisar este orçamento online, acesse o link direto:*`,
      approvalLink
    ].join('\n');

    window.open(`https://wa.me/${fullPhone}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  // Técnico selecionado
  const currentTech = technicians.find((t) => t.id === selectedTechId);

  // Chamados atribuídos a este técnico
  const techTickets = tickets.filter((t) => t.assigned_technician_id === selectedTechId);

  // Chamado despachado aguardando aceite (timeout de 20 min ativo)
  const pendingDispatchTicket = techTickets.find((t) => t.status === 'despachado');

  // Separação refinada para acompanhamento completo pelo técnico
  const inProgressTickets = techTickets.filter((t) =>
    ['em_deslocamento', 'em_atendimento', 'aguardando_orcamento'].includes(t.status)
  );

  const waitingTickets = techTickets.filter((t) =>
    ['visita_agendada', 'aguardando_orcamento', 'aguardando_peca', 'aguardando_terceiro'].includes(t.status)
  );

  const completedTickets = techTickets.filter((t) => t.status === 'concluido');

  const cancelledTickets = techTickets.filter((t) => t.status === 'cancelado');

  // Cálculo de tempo restante de timeout (20 min)
  const [timeRemainingSeconds, setTimeRemainingSeconds] = useState<number>(0);

  useEffect(() => {
    if (!pendingDispatchTicket?.dispatch_timeout_at) {
      const resetTimer = window.setTimeout(() => setTimeRemainingSeconds(0), 0);
      return () => window.clearTimeout(resetTimer);
    }

    const target = new Date(pendingDispatchTicket.dispatch_timeout_at).getTime();

    const updateTimer = () => {
      const now = new Date().getTime();
      const diff = Math.max(0, Math.floor((target - now) / 1000));
      setTimeRemainingSeconds(diff);
    };

    const initTick = window.setTimeout(updateTimer, 0);
    const interval = setInterval(updateTimer, 1000);
    return () => {
      window.clearTimeout(initTick);
      clearInterval(interval);
    };
  }, [pendingDispatchTicket]);

  const formatMinutesSeconds = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleAcceptTicket = (ticketId: string) => {
    triggerHapticFeedback([80, 40, 80]);
    onAcceptTicket(ticketId, selectedTechId);
  };

  const handlePerformCheckIn = (ticket: Ticket) => {
    const school = schools.find((s) => s.id === ticket.school_id);
    if (!school || !currentTech) return;

    // Feedback háptico ao registrar ponto/check-in
    triggerHapticFeedback(120);

    // Simula coordenadas próximas da escola (com leve variação para teste realista)
    const simulatedLat = school.latitude + 0.0008;
    const simulatedLng = school.longitude + 0.0006;

    const res = onCheckIn(ticket.id, currentTech.id, simulatedLat, simulatedLng);
    setCheckInFeedback({
      ticketId: ticket.id,
      msg: res.message,
      dist: res.distanceKm
    });
  };

  const handleAddQuoteItem = () => {
    setQuoteItems([
      ...quoteItems,
      { item_type: 'peca', item_name: '', quantity: 1, unit_price: 0, raw_price_str: '' }
    ]);
  };

  const handleRemoveQuoteItem = (idx: number) => {
    setQuoteItems(quoteItems.filter((_, i) => i !== idx));
  };

  const handleSendQuote = (ticketId: string) => {
    if (!currentTech || !quoteDiagnosis.trim() || quoteItems.length === 0) return;
    const validItems = quoteItems.filter((it) => it.item_name.trim().length > 0);
    if (validItems.length === 0) return;

    triggerHapticFeedback([80, 50, 80]);

    onSubmitQuote(ticketId, currentTech.id, {
      technical_diagnosis: quoteDiagnosis,
      items: validItems.map((it) => ({
        item_type: it.item_type,
        item_name: it.item_name,
        quantity: it.quantity,
        unit_price: it.unit_price
      }))
    });

    setQuoteTicketId(null);
    setQuoteDiagnosis('');
    setQuoteItems([{ item_type: 'peca', item_name: '', quantity: 1, unit_price: 0, raw_price_str: '' }]);
  };

  const handleFinalizeService = (ticketId: string) => {
    if (!currentTech) {
      toast.warning('Selecione o técnico responsável.');
      return;
    }
    if (!serviceSummary.trim() || serviceSummary.trim().length < 3) {
      toast.warning('Preencha o resumo do serviço executado (mínimo 3 caracteres).');
      return;
    }
    if (!schoolRepName.trim() || schoolRepName.trim().length < 2) {
      toast.warning('Preencha o nome do responsável / cliente que conferiu o serviço.');
      return;
    }
    if (!schoolRepDoc.trim() || schoolRepDoc.trim().length < 2) {
      toast.warning('Informe a matrícula, RG ou CPF do responsável.');
      return;
    }
    if (!signatureSvg || signatureSvg.trim().length < 5) {
      toast.warning('Colete a assinatura digital na tela antes de concluir.');
      return;
    }

    // Feedback háptico comemorativo na conclusão formal da OS
    triggerHapticFeedback([100, 50, 100, 50, 200]);

    const ok = onCompleteTicket(ticketId, currentTech.id, {
      service_summary: serviceSummary.trim(),
      school_representative_name: schoolRepName.trim(),
      school_representative_doc: schoolRepDoc.trim(),
      signature_svg: signatureSvg
    });

    if (ok === false) {
      return;
    }

    setCompletionTicketId(null);
    setServiceSummary('');
    setSchoolRepName('');
    setSchoolRepDoc('');
    setSignatureSvg('');
  };

  return (
    <div className="max-w-md mx-auto space-y-5 pb-12 animate-fadeIn">
      {/* Top Header do PWA Mobile-First */}
      <div className="bg-slate-900 text-white rounded-3xl p-5 shadow-xl border border-slate-800">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-600 rounded-xl">
              <Smartphone size={20} className="text-white" />
            </div>
            <div>
              <h3 className="font-bold text-sm tracking-tight">HelpTech PWA de Campo</h3>
              <p className="text-[11px] text-slate-400">Atendimento Técnico DF</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className={`flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                isOnline
                  ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                  : 'text-amber-400 bg-amber-500/10 border-amber-500/20'
              }`}
            >
              {isOnline ? <Wifi size={12} /> : <WifiOff size={12} />}
              <span>{isOnline ? 'GPS Online' : 'Modo Offline'}</span>
            </span>
          </div>
        </div>

        {/* Banner de Sincronização da Fila Offline */}
        {pendingCount > 0 && (
          <div className="mt-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-2.5 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <WifiOff size={15} className="text-amber-400 shrink-0" />
              <div>
                <p className="font-bold text-amber-300 text-[11px]">Fila Offline Ativa</p>
                <p className="text-[10px] text-amber-200/80">
                  {pendingCount} ação(ões) pendente(s) de envio.
                </p>
              </div>
            </div>
            <button
              onClick={async () => {
                setIsFlushing(true);
                try {
                  await flushOfflineQueue(async (mutation) => {
                    if (mutation.action === 'ACCEPT_TICKET') {
                      await acceptDispatchRemote(mutation.ticketId, mutation.payload?.scheduledVisitDate);
                      return true;
                    }
                    if (mutation.action === 'REFUSE_TICKET') {
                      await refuseDispatchRemote(mutation.ticketId, mutation.payload?.reason || 'Recusa offline');
                      return true;
                    }
                    if (mutation.action === 'CHECK_IN') {
                      await checkInRemote(mutation.ticketId, mutation.payload?.lat, mutation.payload?.lng);
                      return true;
                    }
                    if (mutation.action === 'COMPLETE_TICKET') {
                      await completeTicketRemote(
                        mutation.ticketId,
                        mutation.payload?.technicalReport || '',
                        mutation.payload?.closureNotes || '',
                        mutation.payload?.schoolRepDoc || '',
                        mutation.payload?.signatureSvg || ''
                      );
                      return true;
                    }
                    return true;
                  });
                  refreshQueue();
                } finally {
                  setIsFlushing(false);
                }
              }}
              disabled={isFlushing}
              className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 shadow disabled:opacity-50"
            >
              <RefreshCw size={10} className={isFlushing ? 'animate-spin' : ''} />
              <span>{isFlushing ? 'Enviando...' : 'Sincronizar'}</span>
            </button>
          </div>
        )}

        {/* Seletor de Perfil do Técnico */}
        <div className="mt-4 pt-3 border-t border-slate-800">
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
            Técnico em Serviço Ativo:
          </label>
          <select
            value={selectedTechId}
            onChange={(e) => setSelectedTechId(e.target.value)}
            className="w-full bg-slate-800 text-white text-xs font-semibold p-2.5 rounded-xl border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {technicians.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.primary_cre_name}) - Raio: {t.radius_km}km
              </option>
            ))}
          </select>
        </div>

        {currentTech && (
          <div className="mt-2.5 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Base: {currentTech.primary_cre_name}</span>
            <span className="text-blue-300 font-mono">
              Capacidade: {techTickets.length}/{currentTech.max_active_tickets} OS
            </span>
          </div>
        )}
      </div>

      {/* ALERTA DE NOVO CHAMADO DESPACHADO COM TIMEOUT DE 20 MINUTOS */}
      {pendingDispatchTicket && (
        <div className="bg-gradient-to-br from-amber-500/15 via-orange-500/10 to-amber-500/5 border-2 border-amber-500 rounded-3xl p-5 shadow-2xl relative overflow-hidden animate-pulse">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5 text-amber-700 font-black text-xs uppercase tracking-wider">
              <ShieldAlert size={18} className="animate-bounce" /> Novo Chamado Despachado!
            </div>
            <div className="flex items-center gap-1 text-xs font-mono font-bold bg-amber-500 text-white px-2.5 py-1 rounded-full shadow-sm">
              <Clock size={12} />
              <span>{formatMinutesSeconds(timeRemainingSeconds)}</span>
            </div>
          </div>

          <h4 className="font-bold text-slate-900 text-sm leading-snug">
            {pendingDispatchTicket.title}
          </h4>

          <div className="mt-2 text-xs text-slate-600 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <Building2 size={14} className="text-amber-600" />
              {pendingDispatchTicket.school_name}
            </div>
            <div className="flex items-center gap-1.5 text-[11px]">
              <MapPin size={13} className="text-slate-400" />
              {pendingDispatchTicket.school_address} ({pendingDispatchTicket.cre_name})
            </div>
            <div className="text-[11px] text-slate-500 pt-1">
              <strong>Urgência:</strong>{' '}
              <span className="uppercase text-amber-800 font-bold">
                {pendingDispatchTicket.urgency_level}
              </span>{' '}
              • Solicitante: {pendingDispatchTicket.requester_name}
            </div>
          </div>

          {/* Barra de progresso regressiva do timeout */}
          <div className="w-full bg-amber-200 h-1.5 rounded-full mt-3 overflow-hidden">
            <div
              className="bg-amber-600 h-full transition-all duration-1000"
              style={{ width: `${Math.min(100, (timeRemainingSeconds / (20 * 60)) * 100)}%` }}
            />
          </div>
          <span className="text-[10px] text-amber-800/80 block mt-1 text-center">
            Timeout de 20 minutos. Sem aceite, a vaga será repassada ao próximo técnico mais próximo.
          </span>

          <div className="flex flex-col gap-2 mt-4">
            <div className="flex gap-2">
              <button
                onClick={() => handleAcceptTicket(pendingDispatchTicket.id)}
                className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-bold shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 size={16} /> Aceitar Deslocamento
              </button>
              <button
                onClick={() => setRefusalModalTicketId(pendingDispatchTicket.id)}
                className="px-4 py-3 bg-white hover:bg-rose-50 text-rose-600 border border-rose-300 rounded-2xl text-xs font-bold transition-colors flex items-center justify-center gap-1"
              >
                <XCircle size={16} /> Recusar
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                handlePerformCheckIn(pendingDispatchTicket);
              }}
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-xs font-bold shadow transition-transform active:scale-95 flex items-center justify-center gap-1.5"
            >
              <Navigation size={14} /> Já Estou no Local (Aceitar + Check-in Direto)
            </button>
          </div>
        </div>
      )}

      {/* MODAL DE JUSTIFICATIVA DE RECUSA */}
      {refusalModalTicketId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl p-5 max-w-sm w-full space-y-4 shadow-2xl">
            <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <AlertCircle size={18} className="text-rose-600" />
              Justificativa de Recusa do Chamado
            </h4>
            <p className="text-xs text-slate-500">
              Informe o motivo da recusa para que o motor de despacho inteligente redirecione a ordem
              imediatamente:
            </p>
            <textarea
              rows={3}
              value={refusalReason}
              onChange={(e) => setRefusalReason(e.target.value)}
              placeholder="Ex: Pneu furado em rota / Em atendimento complexo que ultrapassa o SLA..."
              className="w-full text-xs p-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 outline-none"
            />
            <div className="flex gap-2">
              <button
                onClick={() => {
                  onRefuseTicket(
                    refusalModalTicketId,
                    selectedTechId,
                    refusalReason || 'Recusa pelo técnico de campo'
                  );
                  setRefusalModalTicketId(null);
                  setRefusalReason('');
                }}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition-colors shadow"
              >
                Confirmar Recusa
              </button>
              <button
                onClick={() => setRefusalModalTicketId(null)}
                className="py-2.5 px-4 bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl"
              >
                Voltar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NAVEGAÇÃO DE ANDAMENTO DOS CHAMADOS DO TÉCNICO */}
      <div className="bg-slate-200/80 p-1 rounded-2xl flex items-center gap-1 text-[11px] font-bold shadow-inner">
        <button
          type="button"
          onClick={() => setTechTab('ativos')}
          className={`flex-1 py-1.5 rounded-xl transition-all flex items-center justify-center gap-1 ${
            techTab === 'ativos'
              ? 'bg-white text-blue-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Em Rota</span>
          <span className="bg-blue-100 text-blue-800 text-[10px] px-1.5 py-0.5 rounded-full font-extrabold">
            {inProgressTickets.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTechTab('aguardando')}
          className={`flex-1 py-1.5 rounded-xl transition-all flex items-center justify-center gap-1 ${
            techTab === 'aguardando'
              ? 'bg-white text-amber-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Aguardando</span>
          <span className="bg-amber-100 text-amber-800 text-[10px] px-1.5 py-0.5 rounded-full font-extrabold">
            {waitingTickets.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTechTab('concluidos')}
          className={`flex-1 py-1.5 rounded-xl transition-all flex items-center justify-center gap-1 ${
            techTab === 'concluidos'
              ? 'bg-white text-emerald-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Concluídos</span>
          <span className="bg-emerald-100 text-emerald-800 text-[10px] px-1.5 py-0.5 rounded-full font-extrabold">
            {completedTickets.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTechTab('cancelados')}
          className={`flex-1 py-1.5 rounded-xl transition-all flex items-center justify-center gap-1 ${
            techTab === 'cancelados'
              ? 'bg-white text-rose-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Cancelados</span>
          <span className="bg-rose-100 text-rose-800 text-[10px] px-1.5 py-0.5 rounded-full font-extrabold">
            {cancelledTickets.length}
          </span>
        </button>
      </div>

      {/* LISTA DE CHAMADOS FILTRADA POR ABA DE ANDAMENTO */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            {techTab === 'ativos' && `Chamados em Atendimento / Rota (${inProgressTickets.length})`}
            {techTab === 'aguardando' && `Chamados Aguardando Resposta ou Peça (${waitingTickets.length})`}
            {techTab === 'concluidos' && `Chamados Finalizados com Sucesso (${completedTickets.length})`}
            {techTab === 'cancelados' && `Chamados Cancelados / Orçamento Reprovado (${cancelledTickets.length})`}
          </h4>
        </div>

        {/* MENSAGEM QUANDO A ABA ESTIVER VAZIA */}
        {(techTab === 'ativos' ? inProgressTickets : techTab === 'aguardando' ? waitingTickets : techTab === 'concluidos' ? completedTickets : cancelledTickets).length === 0 && !pendingDispatchTicket && (
          <div className="bg-white rounded-3xl p-8 text-center border border-slate-200 shadow-sm space-y-2">
            <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto">
              <Wrench size={24} />
            </div>
            <h5 className="font-bold text-xs text-slate-800">
              {techTab === 'ativos' && 'Nenhum chamado em rota ativa no momento'}
              {techTab === 'aguardando' && 'Nenhum chamado aguardando peças ou orçamento'}
              {techTab === 'concluidos' && 'Nenhum chamado concluído ainda'}
              {techTab === 'cancelados' && 'Nenhum chamado cancelado'}
            </h5>
            <p className="text-[11px] text-slate-400">
              {techTab === 'ativos' && 'Você está disponível. Novos chamados despachados tocarão o alerta sonoro e visual acima.'}
              {techTab === 'aguardando' && 'Assim que você lançar um orçamento ou pedir uma peça, o chamado ficará catalogado nesta aba.'}
              {techTab === 'concluidos' && 'Chamados concluídos com assinatura digital do gestor escolar ficarão arquivados aqui.'}
              {techTab === 'cancelados' && 'Chamados cujo orçamento foi reprovado pela escola ou CRE serão exibidos aqui com a justificativa.'}
            </p>
          </div>
        )}

        {/* CARTÃO DE FOCO RÁPIDO DO CHAMADO ATUAL (ROTA GPS WAZE / GOOGLE MAPS EM 1 TOQUE) */}
        {techTab === 'ativos' && inProgressTickets.length > 0 && (() => {
          const focusTicket = inProgressTickets[0];
          const matchedSchool = schools.find((s) => s.id === focusTicket.school_id || s.name === focusTicket.school_name);
          const hasCoords = matchedSchool?.latitude !== undefined && matchedSchool?.longitude !== undefined;
          const gmapsUrl = hasCoords
            ? `https://www.google.com/maps/dir/?api=1&destination=${matchedSchool!.latitude},${matchedSchool!.longitude}`
            : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${focusTicket.school_name}, ${focusTicket.school_address}, Brasília - DF`)}`;
          const wazeUrl = hasCoords
            ? `https://waze.com/ul?ll=${matchedSchool!.latitude},${matchedSchool!.longitude}&navigate=yes`
            : `https://waze.com/ul?q=${encodeURIComponent(`${focusTicket.school_name} ${focusTicket.school_address}`)}&navigate=yes`;

          return (
            <div className="bg-gradient-to-br from-slate-900 to-blue-950 text-white rounded-3xl p-4 shadow-xl border border-blue-800/60 space-y-3 animate-fadeIn">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-200 border border-blue-400/30">
                  <Navigation size={11} /> Chamado em Foco
                </span>
                <span className="font-mono text-[11px] font-bold text-blue-300">{focusTicket.protocol}</span>
              </div>
              <div>
                <h4 className="font-bold text-sm text-white leading-snug">{focusTicket.school_name}</h4>
                <p className="text-[11px] text-slate-300 mt-0.5 truncate">{focusTicket.school_address} • CRE {focusTicket.cre_name}</p>
                <p className="text-[11px] text-blue-200 font-medium mt-1 truncate">🛠️ {focusTicket.title}</p>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <a
                  href={gmapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 shadow transition-colors"
                >
                  <Navigation size={14} /> Google Maps
                </a>
                <a
                  href={wazeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-3 bg-sky-500 hover:bg-sky-400 text-white rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 shadow transition-colors"
                >
                  <MapPin size={14} /> Abrir Waze
                </a>
              </div>
              {focusTicket.status === 'em_deslocamento' && currentTech && (
                <button
                  type="button"
                  onClick={() => {
                    const fallbackLat = matchedSchool?.latitude ?? currentTech.latitude;
                    const fallbackLng = matchedSchool?.longitude ?? currentTech.longitude;
                    const runCheckIn = (lat: number, lng: number) => {
                      const res = onCheckIn(focusTicket.id, currentTech.id, lat, lng);
                      if (res.success) {
                        toast.success(res.message || `Check-in GPS registrado em ${focusTicket.school_name}!`);
                      } else {
                        toast.warning(res.message || 'Fora do raio de check-in.');
                      }
                    };
                    if (navigator.geolocation) {
                      navigator.geolocation.getCurrentPosition(
                        (pos) => runCheckIn(pos.coords.latitude, pos.coords.longitude),
                        () => runCheckIn(fallbackLat, fallbackLng),
                        { enableHighAccuracy: true, timeout: 6000 }
                      );
                    } else {
                      runCheckIn(fallbackLat, fallbackLng);
                    }
                  }}
                  className="w-full py-2.5 bg-white text-slate-900 hover:bg-blue-50 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-1.5 shadow transition-colors"
                >
                  <CheckCircle2 size={15} className="text-emerald-600" /> Cheguei na Escola (Check-in GPS)
                </button>
              )}
            </div>
          );
        })()}

        {/* LISTAGEM DOS CHAMADOS DA ABA SELECIONADA */}
        {(techTab === 'ativos' ? inProgressTickets : techTab === 'aguardando' ? waitingTickets : techTab === 'concluidos' ? completedTickets : cancelledTickets).map((ticket) => (
          <div
            key={ticket.id}
            className="bg-white rounded-3xl p-5 shadow-lg border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <span className="font-mono text-xs font-bold text-blue-700">{ticket.protocol}</span>
                <h5 className="font-bold text-xs text-slate-900 mt-0.5">{ticket.title}</h5>
              </div>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                  ticket.status === 'em_deslocamento'
                    ? 'bg-blue-100 text-blue-800'
                    : ticket.status === 'em_atendimento'
                    ? 'bg-purple-100 text-purple-800'
                    : ticket.status === 'aguardando_orcamento'
                    ? 'bg-amber-100 text-amber-800'
                    : ticket.status === 'concluido'
                    ? 'bg-emerald-100 text-emerald-800'
                    : ticket.status === 'cancelado'
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-slate-100 text-slate-800'
                }`}
              >
                {ticket.status.replace('_', ' ')}
              </span>
            </div>

            <div className="text-xs text-slate-600 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                <Building2 size={14} className="text-blue-600" />
                {ticket.school_name}
              </div>
              <div className="flex items-center gap-1.5 text-[11px]">
                <MapPin size={13} className="text-slate-400" />
                {ticket.school_address} ({ticket.cre_name})
              </div>
              <div className="flex items-center gap-1.5 text-[11px]">
                <Phone size={13} className="text-slate-400" />
                {ticket.requester_name}: {ticket.requester_phone}
              </div>
            </div>

            {/* BOTÃO PARA VISUALIZAR A LINHA DO TEMPO COMPLETA DESTE CHAMADO */}
            <button
              type="button"
              onClick={() => setTimelineTicket(ticket)}
              className="w-full py-2 bg-slate-50 hover:bg-blue-50 hover:text-blue-700 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-2xs"
            >
              <Clock size={14} className="text-blue-600" />
              <span>Ver Andamento & Linha do Tempo</span>
            </button>

            {/* SE O CHAMADO FOI CANCELADO, EXIBE O PARECER REAL */}
            {ticket.status === 'cancelado' && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-900 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-rose-800">
                  <XCircle size={15} />{' '}
                  {ticket.quote?.status === 'rejeitado'
                    ? 'Chamado Encerrado / Orçamento Reprovado'
                    : 'Ordem de Serviço Cancelada'}
                </div>
                <p className="text-[11px] text-rose-700">
                  {ticket.quote?.decision_reason
                    ? `Motivo: "${ticket.quote.decision_reason}" (por ${ticket.quote.decision_by_name || 'Gestão da CRE/Escola'})`
                    : ticket.notes || 'Ordem de serviço cancelada pela Central de Atendimento.'}
                </p>
              </div>
            )}

            {/* SE O CHAMADO JÁ FOI CONCLUÍDO, EXIBE O RESUMO DO LAUDO */}
            {ticket.status === 'concluido' && ticket.completion && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-900 space-y-1.5">
                <div className="font-bold flex items-center gap-1.5 text-emerald-800">
                  <CheckCircle2 size={15} /> Atendimento Concluído com Sucesso
                </div>
                <p className="text-[11.5px] text-emerald-800">
                  {ticket.completion.service_summary}
                </p>
                <div className="text-[10.5px] text-emerald-700 flex justify-between items-center pt-1 border-t border-emerald-200">
                  <span>Assinado por: <strong>{ticket.completion.school_representative_name}</strong></span>
                  <span>{new Date(ticket.completion.completed_at).toLocaleDateString('pt-BR')}</span>
                </div>
              </div>
            )}

            {/* AÇÃO RÁPIDA: CONTATO DIRETO VIA WHATSAPP COM O SOLICITANTE */}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleOpenWhatsApp(ticket.requester_phone, ticket.protocol, ticket.school_name, ticket.requester_name)}
                className="flex-1 py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-sm"
              >
                <MessageSquare size={14} /> WhatsApp com Solicitante
              </button>
              <button
                type="button"
                onClick={() => setScheduleModalTicketId(ticket.id)}
                className="py-2 px-3 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1"
                title="Agendar data com o solicitante"
              >
                <Calendar size={14} /> Agendar
              </button>
            </div>

            {/* FEEDBACK DE CHECK-IN GPS */}
            {checkInFeedback && checkInFeedback.ticketId === ticket.id && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl text-[11px] text-emerald-900 flex items-start gap-2">
                <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                <span>{checkInFeedback.msg}</span>
              </div>
            )}

            {/* BOTÕES DE FLUXO CONFORME O STATUS DO CHAMADO */}
            <div className="space-y-2.5 pt-1 border-t border-slate-100">
              {ticket.status === 'visita_agendada' && (
                <div className="p-3 bg-purple-50 rounded-2xl border border-purple-200 text-xs text-purple-900 space-y-1.5">
                  <div className="font-bold flex items-center gap-1.5">
                    <Calendar size={14} className="text-purple-600" /> ⏸️ Chamado Pausado (Visita Agendada)
                  </div>
                  <p className="text-[11.5px]">
                    Data/Hora: <strong>{ticket.scheduled_visit_at ? new Date(ticket.scheduled_visit_at).toLocaleString('pt-BR') : 'A definir'}</strong>
                  </p>
                  {ticket.scheduled_visit_notes && (
                    <p className="text-[11px] text-purple-700">Obs: {ticket.scheduled_visit_notes}</p>
                  )}
                  <button
                    onClick={() => (onResumeService ? onResumeService(ticket.id) : handleAcceptTicket(ticket.id))}
                    className="w-full mt-2 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Navigation size={14} /> ▶️ Retomar Atendimento Agora
                  </button>
                </div>
              )}

              {ticket.status === 'em_deslocamento' && (
                <button
                  onClick={() => handlePerformCheckIn(ticket)}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow"
                >
                  <Navigation size={15} /> Realizar Check-in GPS de Chegada
                </button>
              )}

              {ticket.status === 'em_atendimento' && (
                <div className="space-y-2.5">
                  {/* SE JÁ TIVER ORÇAMENTO APROVADO, DESTACA NA TELA */}
                  {ticket.quote && ticket.quote.status === 'aprovado' && (
                    <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-xl text-xs text-emerald-900 flex items-center justify-between">
                      <div className="flex items-center gap-1.5 font-bold">
                        <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                        <span>Orçamento Aprovado pelo Cliente!</span>
                      </div>
                      <span className="font-mono font-black text-emerald-800">
                        {formatCurrencyBRL(ticket.quote.total_amount)}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => {
                        setQuoteTicketId(ticket.id);
                        setCompletionTicketId(null);
                      }}
                      className="py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-2xl text-xs font-bold transition-colors flex items-center justify-center gap-1 shadow"
                    >
                      <FileSpreadsheet size={15} />{' '}
                      {ticket.quote ? 'Atualizar Orçamento' : 'Lançar Orçamento'}
                    </button>
                    <button
                      onClick={() => {
                        if (ticket.quote && ticket.quote.status === 'pendente') {
                          toast.warning('O orçamento deste chamado ainda está pendente de aprovação pelo cliente.', 'Orçamento Pendente');
                          return;
                        }
                        setCompletionTicketId(ticket.id);
                        setQuoteTicketId(null);
                        setSchoolRepName(ticket.requester_name);
                      }}
                      className="py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-bold transition-colors flex items-center justify-center gap-1 shadow"
                    >
                      <CheckCircle2 size={15} /> Concluir c/ Assinatura
                    </button>
                  </div>

                  {/* Opções de Pausa do Chamado (Apenas quando necessário) */}
                  <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                      ⏸️ Pausar Chamado (Somente se necessário):
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPartsModalTicketId(ticket.id)}
                        className="py-1.5 px-2 bg-white hover:bg-blue-50 hover:text-blue-700 text-slate-700 border border-slate-200 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors"
                      >
                        <Package size={13} /> Aguardar Peça
                      </button>
                      <button
                        type="button"
                        onClick={() => setThirdPartyModalTicketId(ticket.id)}
                        className="py-1.5 px-2 bg-white hover:bg-amber-50 hover:text-amber-700 text-slate-700 border border-slate-200 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors"
                      >
                        <ExternalLink size={13} /> Aguardar Terceiro
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {ticket.status === 'aguardando_orcamento' && (
                <div className="p-3.5 bg-amber-50 rounded-2xl border-2 border-amber-300 text-xs text-amber-950 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="font-extrabold flex items-center gap-1.5 text-amber-900">
                      <Clock size={15} className="text-amber-600" /> ⏳ Aguardando Aprovação do Orçamento
                    </div>
                    <span className="font-mono font-black text-sm text-amber-950 bg-amber-200/70 px-2 py-0.5 rounded-lg">
                      {formatCurrencyBRL(ticket.quote?.total_amount || 0)}
                    </span>
                  </div>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    A conclusão da OS fica bloqueada até que o cliente aprove o orçamento. Envie o link direto pelo WhatsApp ou registre a aprovação presencial:
                  </p>

                  <div className="space-y-1.5">
                    {ticket.quote && (
                      <button
                        type="button"
                        onClick={() =>
                          handleSendQuoteWhatsApp(
                            ticket.requester_phone,
                            ticket.protocol,
                            ticket.school_name,
                            ticket.requester_name,
                            ticket.quote!.technical_diagnosis,
                            ticket.quote!.items,
                            ticket.quote!.total_amount
                          )
                        }
                        className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-sm"
                      >
                        <MessageSquare size={14} /> 📲 Enviar Orçamento p/ Cliente no WhatsApp
                      </button>
                    )}

                    {onDecideQuote && (
                      <div className="grid grid-cols-2 gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            onDecideQuote(
                              ticket.id,
                              true,
                              `${ticket.requester_name} (Autorizado ao Técnico)`
                            )
                          }
                          className="py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[11px] font-bold transition-colors flex items-center justify-center gap-1 shadow-xs"
                        >
                          <CheckCircle2 size={13} /> Cliente Aprovou
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectQuoteModalTicket(ticket);
                            setRejectQuoteReason('Orçamento não autorizado pelo cliente.');
                          }}
                          className="py-2 bg-white hover:bg-rose-50 text-rose-600 border border-rose-300 rounded-xl text-[11px] font-bold transition-colors flex items-center justify-center gap-1"
                        >
                          <XCircle size={13} /> Cliente Recusou
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {ticket.status === 'aguardando_peca' && (
                <div className="p-3 bg-blue-50 rounded-2xl border border-blue-200 text-xs text-blue-900 space-y-2">
                  <div className="font-bold flex items-center gap-1.5">
                    <Package size={14} className="text-blue-600" /> ⏸️ Chamado Pausado: Aguardando Peça
                  </div>
                  <p className="text-[11px] text-slate-700">
                    Peça solicitada: <strong>{ticket.pending_part_notes || 'Componente em solicitação'}</strong>
                  </p>
                  {onResumeService && (
                    <button
                      onClick={() => onResumeService(ticket.id)}
                      className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1 shadow-xs"
                    >
                      <Wrench size={13} /> ▶️ Peça Recebida (Retomar Atendimento)
                    </button>
                  )}
                </div>
              )}

              {ticket.status === 'aguardando_terceiro' && (
                <div className="p-3 bg-amber-50 rounded-2xl border border-amber-200 text-xs text-amber-900 space-y-2">
                  <div className="font-bold flex items-center gap-1.5">
                    <ExternalLink size={14} className="text-amber-600" /> ⏸️ Chamado Pausado: Aguardando Terceiro
                  </div>
                  <p className="text-[11px] text-slate-700">
                    Dependência: <strong>{ticket.third_party_notes || 'Atuação de provedor de internet ou concessionária elétrica.'}</strong>
                  </p>
                  {onResumeService && (
                    <button
                      onClick={() => onResumeService(ticket.id)}
                      className="w-full py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1 shadow-xs"
                    >
                      <Wrench size={13} /> ▶️ Terceiro Concluiu (Retomar Atendimento)
                    </button>
                  )}
                </div>
              )}

              {/* BLOCO DE NOTAS E OBSERVAÇÕES DO TÉCNICO DIRETO NO CHAMADO */}
              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                  <span>💬 Notas & Observações do Chamado</span>
                  <span className="text-[10px] text-blue-600 font-semibold">
                    {ticket.history?.length || 0} registro(s)
                  </span>
                </div>

                {/* Exibe as últimas notas para o técnico acompanhar */}
                {ticket.history && ticket.history.filter((h) => h.note).length > 0 ? (
                  <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                    {ticket.history
                      .filter((h) => h.note)
                      .slice(0, 3)
                      .map((h, i) => (
                        <div
                          key={h.id || i}
                          className="p-2 bg-white rounded-xl border border-slate-200 text-[11px] space-y-0.5"
                        >
                          <div className="flex items-center justify-between text-[10px] text-slate-500">
                            <strong className="text-slate-800">{h.author_name}</strong>
                            <span>{new Date(h.created_at).toLocaleString('pt-BR')}</span>
                          </div>
                          <p className="text-slate-700 leading-snug">{h.note}</p>
                        </div>
                      ))}
                  </div>
                ) : ticket.notes ? (
                  <div className="p-2 bg-white rounded-xl border border-slate-200 text-[11px] text-slate-700">
                    {ticket.notes}
                  </div>
                ) : null}

                {/* Campo para o técnico inserir nova nota (bloqueado se encerrado) */}
                {onAddTicketNote && ticket.status !== 'concluido' && ticket.status !== 'cancelado' && (
                  <div className="flex gap-1.5 pt-1">
                    <input
                      type="text"
                      value={techNoteInputs[ticket.id] || ''}
                      onChange={(e) =>
                        setTechNoteInputs({ ...techNoteInputs, [ticket.id]: e.target.value })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && (techNoteInputs[ticket.id] || '').trim()) {
                          e.preventDefault();
                          onAddTicketNote(
                            ticket.id,
                            techNoteInputs[ticket.id].trim(),
                            currentTech?.name || 'Técnico de Campo',
                            'Técnico de Campo'
                          );
                          setTechNoteInputs({ ...techNoteInputs, [ticket.id]: '' });
                        }
                      }}
                      placeholder="Adicionar nota técnica ao chamado..."
                      className="flex-1 text-xs p-2 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const text = (techNoteInputs[ticket.id] || '').trim();
                        if (!text) return;
                        onAddTicketNote(
                          ticket.id,
                          text,
                          currentTech?.name || 'Técnico de Campo',
                          'Técnico de Campo'
                        );
                        setTechNoteInputs({ ...techNoteInputs, [ticket.id]: '' });
                      }}
                      className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors shrink-0 shadow-xs"
                    >
                      Salvar Nota
                    </button>
                  </div>
                )}
              </div>

              <button
                onClick={() => onViewOS(ticket)}
                className="w-full py-1.5 text-slate-500 hover:text-slate-800 text-[11px] font-semibold flex items-center justify-center gap-1"
              >
                <Eye size={12} /> Visualizar / Imprimir OS Completa
              </button>
            </div>

            {/* FORMULÁRIO DE ORÇAMENTO EXPANSÍVEL */}
            {quoteTicketId === ticket.id && (
              <div className="bg-slate-50 p-4 rounded-2xl border border-amber-200 space-y-3 animate-fadeIn">
                <div className="font-bold text-xs text-slate-800 flex items-center justify-between">
                  <span>Diagnóstico & Orçamento de Peças/Mão de Obra</span>
                  <button
                    onClick={() => setQuoteTicketId(null)}
                    className="text-slate-400 hover:text-slate-600 text-xs"
                  >
                    Cancelar
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Laudo Técnico Detalhado *
                  </label>
                  <textarea
                    rows={2}
                    value={quoteDiagnosis}
                    onChange={(e) => setQuoteDiagnosis(e.target.value)}
                    placeholder="Ex: Identificado curto-circuito no transformador interno..."
                    className="w-full text-xs p-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-600">Itens do Orçamento</span>
                    <button
                      type="button"
                      onClick={handleAddQuoteItem}
                      className="text-[11px] text-blue-600 font-semibold flex items-center gap-0.5"
                    >
                      <Plus size={12} /> Adicionar Item
                    </button>
                  </div>

                  {quoteItems.map((item, idx) => (
                    <div key={idx} className="bg-white p-2.5 rounded-xl border border-slate-200 space-y-2">
                      <div className="flex gap-2">
                        <select
                          value={item.item_type}
                          onChange={(e) => {
                            const updated = [...quoteItems];
                            updated[idx].item_type = e.target.value as any;
                            setQuoteItems(updated);
                          }}
                          className="text-[11px] p-1 border rounded-lg bg-slate-50"
                        >
                          <option value="peca">Peça</option>
                          <option value="servico">Serviço</option>
                        </select>
                        <input
                          type="text"
                          value={item.item_name}
                          onChange={(e) => {
                            const updated = [...quoteItems];
                            updated[idx].item_name = e.target.value;
                            setQuoteItems(updated);
                          }}
                          placeholder="Descrição do item ou peça"
                          className="flex-1 text-[11px] p-1 border rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setScanTargetQuoteIndex(idx);
                            setShowScanner(true);
                          }}
                          className="p-1 text-slate-500 hover:text-blue-600 border border-slate-200 rounded-lg hover:bg-blue-50 transition-colors"
                          title="Escanear código de barras ou serial da peça"
                        >
                          <QrCode size={14} />
                        </button>
                        {quoteItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveQuoteItem(idx)}
                            className="text-rose-500 p-1"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                      <div className="flex gap-2 text-[11px] items-center">
                        <div className="w-16">
                          <label className="text-[10px] text-slate-500 font-bold block mb-0.5">Qtd</label>
                          <input
                            type="number"
                            min={1}
                            value={item.quantity}
                            onChange={(e) => {
                              const updated = [...quoteItems];
                              updated[idx].quantity = parseInt(e.target.value) || 1;
                              setQuoteItems(updated);
                            }}
                            className="w-full p-1 border border-slate-300 rounded-lg text-center font-bold text-slate-800"
                          />
                        </div>
                        <div className="flex-1">
                          <label className="text-[10px] text-slate-500 font-bold block mb-0.5">
                            Preço Unit. (R$)
                          </label>
                          <div className="relative flex items-center">
                            <span className="absolute left-2 text-[10px] font-bold text-slate-400 select-none pointer-events-none">
                              R$
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={
                                item.raw_price_str !== undefined
                                  ? item.raw_price_str
                                  : formatBRLAmount(item.unit_price)
                              }
                              placeholder="0,00"
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => {
                                const val = e.target.value;
                                const parsed = parseCurrencyInput(val);
                                const updated = [...quoteItems];
                                updated[idx].raw_price_str = val;
                                updated[idx].unit_price = parsed;
                                setQuoteItems(updated);
                              }}
                              onBlur={() => {
                                const updated = [...quoteItems];
                                updated[idx].raw_price_str =
                                  updated[idx].unit_price > 0
                                    ? formatBRLAmount(updated[idx].unit_price)
                                    : '';
                                setQuoteItems(updated);
                              }}
                              className="w-full pl-6 pr-2 py-1 text-xs border border-slate-300 rounded-lg text-right font-semibold text-slate-800 focus:ring-2 focus:ring-amber-500 outline-none"
                            />
                          </div>
                        </div>
                        <div className="flex-1 text-right">
                          <label className="text-[10px] text-slate-500 font-bold block mb-0.5">Subtotal</label>
                          <span className="font-bold text-slate-900 text-xs block py-1">
                            {formatCurrencyBRL((item.quantity || 1) * (item.unit_price || 0))}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* TOTAL GERAL DO ORÇAMENTO EM REAL TIME */}
                  <div className="bg-amber-100/90 border border-amber-300 rounded-xl p-3 flex items-center justify-between shadow-2xs">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-900 block">
                        Total do Orçamento
                      </span>
                      <span className="text-[10px] text-amber-700 font-semibold">
                        {quoteItems.length} {quoteItems.length === 1 ? 'item lançado' : 'itens lançados'} • Cálculo em tempo real
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-base font-black text-amber-950 font-mono">
                        {formatCurrencyBRL(
                          quoteItems.reduce(
                            (acc, it) => acc + (Number(it.quantity) || 1) * (Number(it.unit_price) || 0),
                            0
                          )
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleSendQuote(ticket.id)}
                  className="w-full py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow transition-colors flex items-center justify-center gap-1.5"
                >
                  <Send size={14} /> Enviar Orçamento para o Diretor
                </button>
              </div>
            )}

            {/* FORMULÁRIO DE ENCERRAMENTO COM ASSINATURA VETORIAL */}
            {completionTicketId === ticket.id && (
              <div className="bg-slate-50 p-4 rounded-2xl border border-emerald-300 space-y-4 animate-fadeIn">
                <div className="font-bold text-xs text-slate-800 flex items-center justify-between">
                  <span>Encerramento de OS & Assinatura Digital</span>
                  <button
                    onClick={() => setCompletionTicketId(null)}
                    className="text-slate-400 hover:text-slate-600 text-xs"
                  >
                    Fechar
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Resumo do Serviço Executado *
                  </label>
                  <textarea
                    rows={2}
                    value={serviceSummary}
                    onChange={(e) => setServiceSummary(e.target.value)}
                    placeholder="Ex: Troca da ventoinha do cooler, aplicação de pasta térmica e testes operacionais aprovados..."
                    className="w-full text-xs p-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      Nome do Gestor Escolar *
                    </label>
                    <input
                      type="text"
                      value={schoolRepName}
                      onChange={(e) => setSchoolRepName(e.target.value)}
                      placeholder="Diretor / Secretário"
                      className="w-full p-1.5 border rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      Matrícula HelpTech / CPF *
                    </label>
                    <input
                      type="text"
                      value={schoolRepDoc}
                      onChange={(e) => setSchoolRepDoc(e.target.value)}
                      placeholder="Matrícula HelpTech"
                      className="w-full p-1.5 border rounded-lg text-xs"
                    />
                  </div>
                </div>

                {/* Pad de Assinatura Eletrônica em Tela */}
                <SignaturePad onSave={(svg) => setSignatureSvg(svg)} />

                <button
                  type="button"
                  onClick={() => handleFinalizeService(ticket.id)}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md transition-colors flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 size={16} /> Emitir Conclusão & Gerar Comprovante
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* MODAL DE AGENDAMENTO DE VISITA */}
      {scheduleModalTicketId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl p-5 max-w-sm w-full space-y-3.5 shadow-2xl">
            <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Calendar size={18} className="text-purple-600" />
              Agendar Visita com a Escola
            </h4>
            <p className="text-xs text-slate-500">
              Combine a data e horário ideal com o gestor escolar. O solicitante receberá notificação no WhatsApp.
            </p>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Data e Horário da Visita *
              </label>
              <input
                type="datetime-local"
                value={scheduleDateTime}
                onChange={(e) => setScheduleDateTime(e.target.value)}
                className="w-full text-xs p-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Observações do Agendamento
              </label>
              <textarea
                rows={2}
                value={scheduleNotes}
                onChange={(e) => setScheduleNotes(e.target.value)}
                placeholder="Ex: Comparecer no turno matutino, procurar a vice-diretora..."
                className="w-full text-xs p-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={!scheduleDateTime}
                onClick={() => {
                  if (onScheduleVisit && scheduleModalTicketId) {
                    onScheduleVisit(scheduleModalTicketId, scheduleDateTime, scheduleNotes);
                  }
                  setScheduleModalTicketId(null);
                  setScheduleDateTime('');
                  setScheduleNotes('');
                }}
                className="flex-1 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-colors shadow"
              >
                Confirmar Agendamento
              </button>
              <button
                type="button"
                onClick={() => setScheduleModalTicketId(null)}
                className="py-2.5 px-4 bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE AGUARDAR PEÇA */}
      {partsModalTicketId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl p-5 max-w-sm w-full space-y-3.5 shadow-2xl">
            <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Package size={18} className="text-blue-600" />
              Solicitar Peça de Reposição
            </h4>
            <p className="text-xs text-slate-500">
              Descreva a peça necessária para que a logística da Central HelpTech faça o envio. O SLA do chamado é congelado.
            </p>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Descrição da Peça / Especificações Técnicas *
              </label>
              <textarea
                rows={3}
                value={partNotes}
                onChange={(e) => setPartNotes(e.target.value)}
                placeholder="Ex: Memória RAM 8GB DDR4 2666MHz ou Placa de rede Gigabit PCI Express..."
                className="w-full text-xs p-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={!partNotes.trim()}
                onClick={() => {
                  if (onSetWaitingParts && partsModalTicketId) {
                    onSetWaitingParts(partsModalTicketId, partNotes);
                  }
                  setPartsModalTicketId(null);
                  setPartNotes('');
                }}
                className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-colors shadow"
              >
                Registrar Espera de Peça
              </button>
              <button
                type="button"
                onClick={() => setPartsModalTicketId(null)}
                className="py-2.5 px-4 bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE AGUARDAR TERCEIRO */}
      {thirdPartyModalTicketId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl p-5 max-w-sm w-full space-y-3.5 shadow-2xl">
            <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <ExternalLink size={18} className="text-amber-600" />
              Aguardar Serviço de Terceiro / Provedor
            </h4>
            <p className="text-xs text-slate-500">
              Indique a dependência externa (operadora de telecomunicação, rede elétrica externa Neoenergia, etc.).
            </p>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Identificação do Terceiro & Protocolo Externo *
              </label>
              <textarea
                rows={3}
                value={thirdPartyNotes}
                onChange={(e) => setThirdPartyNotes(e.target.value)}
                placeholder="Ex: Falha no link de fibra ótica da operadora. Protocolo externo aberto junto ao provedor..."
                className="w-full text-xs p-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={!thirdPartyNotes.trim()}
                onClick={() => {
                  if (onSetWaitingThirdParty && thirdPartyModalTicketId) {
                    onSetWaitingThirdParty(thirdPartyModalTicketId, thirdPartyNotes);
                  }
                  setThirdPartyModalTicketId(null);
                  setThirdPartyNotes('');
                }}
                className="flex-1 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-colors shadow"
              >
                Registrar Espera de Terceiro
              </button>
              <button
                type="button"
                onClick={() => setThirdPartyModalTicketId(null)}
                className="py-2.5 px-4 bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE ANDAMENTO & LINHA DO TEMPO COMPLETA DO CHAMADO */}
      {timelineTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                  {timelineTicket.protocol}
                </span>
                <h4 className="font-extrabold text-sm text-slate-900 mt-1">
                  Linha do Tempo de Atendimento
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setTimelineTicket(null)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold"
              >
                ✕
              </button>
            </div>

            {/* Resumo da Escola */}
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-700 space-y-1">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <Building2 size={15} className="text-blue-600" />
                {timelineTicket.school_name} (CRE {timelineTicket.cre_name})
              </div>
              <p className="text-[11px] text-slate-500">
                <strong>Defeito:</strong> {timelineTicket.title}
              </p>
            </div>

            {/* LINHA DO TEMPO VERTICAL COM OS 5 MARCOS DO CHAMADO */}
            <div className="space-y-4 relative before:absolute before:inset-0 before:left-3.5 before:w-0.5 before:bg-slate-200 pt-2">
              {/* Marco 1: Abertura */}
              <div className="relative flex items-start gap-3 pl-1">
                <div className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0 z-10 text-[10px] font-bold shadow">
                  1
                </div>
                <div className="flex-1 bg-white p-3 rounded-xl border border-slate-200 text-xs">
                  <div className="flex items-center justify-between font-bold text-slate-800">
                    <span>Abertura pela Unidade Escolar</span>
                    <span className="text-[10px] text-slate-400 font-normal">
                      {new Date(timelineTicket.created_at).toLocaleString('pt-BR')}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">
                    Solicitante: <strong>{timelineTicket.requester_name}</strong> ({timelineTicket.requester_role}) • WhatsApp: {timelineTicket.requester_phone}
                  </p>
                </div>
              </div>

              {/* Marco 2: Despacho e Aceite */}
              <div className="relative flex items-start gap-3 pl-1">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 z-10 text-[10px] font-bold shadow ${
                  timelineTicket.assigned_technician_id ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-600'
                }`}>
                  2
                </div>
                <div className="flex-1 bg-white p-3 rounded-xl border border-slate-200 text-xs">
                  <div className="flex items-center justify-between font-bold text-slate-800">
                    <span>Atribuição & Aceite do Técnico</span>
                    <span className="text-[10px] text-slate-400 font-normal">
                      {timelineTicket.updated_at ? new Date(timelineTicket.updated_at).toLocaleTimeString('pt-BR') : ''}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">
                    Técnico: <strong>{timelineTicket.assigned_technician_name || 'Aguardando despacho'}</strong>
                  </p>
                </div>
              </div>

              {/* Marco 3: Chegada e Check-in GPS */}
              <div className="relative flex items-start gap-3 pl-1">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 z-10 text-[10px] font-bold shadow ${
                  timelineTicket.arrived_at ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-600'
                }`}>
                  3
                </div>
                <div className="flex-1 bg-white p-3 rounded-xl border border-slate-200 text-xs">
                  <div className="flex items-center justify-between font-bold text-slate-800">
                    <span>Check-in Presencial GPS na Escola</span>
                    <span className="text-[10px] text-slate-400 font-normal">
                      {timelineTicket.arrived_at ? new Date(timelineTicket.arrived_at).toLocaleString('pt-BR') : 'Pendente'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">
                    {timelineTicket.arrived_at
                      ? 'Localização geográfica validada dentro do perímetro oficial da escola.'
                      : 'Técnico ainda não efetuou o check-in presencial no local.'}
                  </p>
                </div>
              </div>

              {/* Marco 4: Diagnóstico & Orçamento */}
              {timelineTicket.quote && (
                <div className="relative flex items-start gap-3 pl-1">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 z-10 text-[10px] font-bold shadow ${
                    timelineTicket.quote.status === 'aprovado'
                      ? 'bg-emerald-600 text-white'
                      : timelineTicket.quote.status === 'rejeitado'
                      ? 'bg-rose-600 text-white'
                      : 'bg-amber-500 text-white'
                  }`}>
                    4
                  </div>
                  <div className="flex-1 bg-white p-3 rounded-xl border border-slate-200 text-xs">
                    <div className="flex items-center justify-between font-bold text-slate-800">
                      <span>Orçamento de Peças & Serviços</span>
                      <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                        timelineTicket.quote.status === 'aprovado'
                          ? 'bg-emerald-100 text-emerald-800'
                          : timelineTicket.quote.status === 'rejeitado'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {timelineTicket.quote.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1">
                      Total: <strong>{formatCurrencyBRL(timelineTicket.quote.total_amount)}</strong> ({timelineTicket.quote.items.length} itens)
                    </p>
                    {timelineTicket.quote.decision_reason && (
                      <p className="text-[11px] text-rose-600 mt-1">
                        Parecer do Gestor: "{timelineTicket.quote.decision_reason}"
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Marco 5: Conclusão & Assinatura */}
              <div className="relative flex items-start gap-3 pl-1">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 z-10 text-[10px] font-bold shadow ${
                  timelineTicket.status === 'concluido' ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-600'
                }`}>
                  5
                </div>
                <div className="flex-1 bg-white p-3 rounded-xl border border-slate-200 text-xs">
                  <div className="flex items-center justify-between font-bold text-slate-800">
                    <span>Encerramento & Assinatura Digital</span>
                    <span className="text-[10px] text-slate-400 font-normal">
                      {timelineTicket.resolved_at ? new Date(timelineTicket.resolved_at).toLocaleString('pt-BR') : 'Em andamento'}
                    </span>
                  </div>
                  {timelineTicket.completion ? (
                    <div className="text-[11px] text-slate-600 mt-1 space-y-1">
                      <p>Gestor que Aprovou: <strong>{timelineTicket.completion.school_representative_name}</strong> ({timelineTicket.completion.school_representative_doc})</p>
                      <p className="text-emerald-700 font-semibold">Assinatura digital colhida e arquivada.</p>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400 mt-1">Aguardando execução e coleta de assinatura do diretor.</p>
                  )}
                </div>
              </div>
            </div>

            {timelineTicket.history && timelineTicket.history.length > 0 && (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block">
                  Registros de Notas & Histórico ({timelineTicket.history.length})
                </span>
                <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                  {timelineTicket.history.map((h) => (
                    <div key={h.id} className="bg-white border border-slate-200 rounded-lg p-2 text-[11px]">
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span className="font-bold text-slate-700">{h.author_name} ({h.author_role})</span>
                        <span>{new Date(h.created_at).toLocaleString('pt-BR')}</span>
                      </div>
                      {h.note && <p className="text-slate-700 mt-0.5 font-medium">{h.note}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => {
                  onViewOS(timelineTicket);
                  setTimelineTicket(null);
                }}
                className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-colors shadow flex items-center justify-center gap-1.5"
              >
                <Eye size={14} /> Abrir Ordem de Serviço Oficial
              </button>
              <button
                type="button"
                onClick={() => setTimelineTicket(null)}
                className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL MOBILE-FRIENDLY DE RECUSA DE ORÇAMENTO PELO CLIENTE */}
      {rejectQuoteModalTicket && onDecideQuote && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 animate-fadeIn"
          onClick={() => setRejectQuoteModalTicket(null)}
        >
          <div
            className="bg-white rounded-3xl p-5 max-w-md w-full space-y-4 shadow-2xl border border-rose-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h4 className="font-bold text-sm text-rose-800 flex items-center gap-1.5">
                <XCircle size={16} /> Registrar Recusa de Orçamento
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                OS <strong>{rejectQuoteModalTicket.protocol}</strong> • {rejectQuoteModalTicket.school_name}
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="text-[10.5px] font-bold text-slate-600 uppercase">Motivos rápidos (1 toque):</span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Valor acima do orçamento da escola',
                  'Escola optou por não reparar agora',
                  'Aguardando liberação de verba / PDDE'
                ].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setRejectQuoteReason(opt)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-colors ${
                      rejectQuoteReason === opt
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-rose-50'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Motivo da recusa *</label>
              <textarea
                rows={2}
                value={rejectQuoteReason}
                onChange={(e) => setRejectQuoteReason(e.target.value)}
                className="w-full p-2.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 outline-none"
                placeholder="Descreva o motivo informado pelo gestor escolar..."
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectQuoteModalTicket(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={rejectQuoteReason.trim().length < 5}
                onClick={() => {
                  onDecideQuote(
                    rejectQuoteModalTicket.id,
                    false,
                    rejectQuoteModalTicket.requester_name,
                    rejectQuoteReason.trim()
                  );
                  toast.info(`Recusa registrada na OS ${rejectQuoteModalTicket.protocol}.`);
                  setRejectQuoteModalTicket(null);
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold shadow"
              >
                Confirmar Recusa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE LEITURA DE CÓDIGO DE BARRAS / SERIAL DE PEÇA */}
      <BarcodeScannerModal
        isOpen={showScanner}
        onClose={() => {
          setShowScanner(false);
          setScanTargetQuoteIndex(null);
        }}
        onScanSuccess={(detectedCode) => {
          if (scanTargetQuoteIndex !== null && quoteItems[scanTargetQuoteIndex]) {
            const updated = [...quoteItems];
            updated[scanTargetQuoteIndex].item_name = detectedCode;
            setQuoteItems(updated);
          }
          setShowScanner(false);
          setScanTargetQuoteIndex(null);
        }}
        title="Escanear Código de Barras / Serial de Peça"
      />
    </div>
  );
};

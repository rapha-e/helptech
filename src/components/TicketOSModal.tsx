import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { Ticket } from '../data/seedData';
import { toast } from '../lib/toast';
import { X, Printer, ShieldCheck, MapPin, Building2, Calendar, Phone, CheckCircle2, RotateCcw, Link2, Check } from 'lucide-react';

interface TicketOSModalProps {
  ticket: Ticket;
  onClose: () => void;
  onAddNote?: (note: string) => void;
  onReopenTicket?: (ticket: Ticket, reason: string) => Ticket | null | void;
}

export const TicketOSModal: React.FC<TicketOSModalProps> = ({ ticket, onClose, onAddNote, onReopenTicket }) => {
  const [newNote, setNewNote] = React.useState('');
  const [showReopenBox, setShowReopenBox] = React.useState(false);
  const [reopenReason, setReopenReason] = React.useState('');
  const [copiedLink, setCopiedLink] = React.useState(false);
  const isClosed = ticket.status === 'concluido' || ticket.status === 'cancelado';

  const handleCopyTrackingLink = async () => {
    const url = `${window.location.origin}/?protocol=${encodeURIComponent(ticket.protocol)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      toast.success(`Link de acompanhamento da ${ticket.protocol} copiado!`);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      toast.info(`Link: ${url}`);
    }
  };

  useEffect(() => {
    document.body.classList.add('printing-modal-open');
    return () => {
      document.body.classList.remove('printing-modal-open');
    };
  }, []);

  const handlePrint = () => {
    window.print();
  };

  const modalContent = (
    <div className="printable-modal-root fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm overflow-y-auto animate-fadeIn">
      <div className="printable-modal-card bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Barra superior de ações */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white border-b border-slate-800 print:hidden">
          <div className="flex items-center gap-2">
            <ShieldCheck className="text-emerald-400" size={20} />
            <span className="font-semibold text-sm">Comprovante Oficial de Ordem de Serviço (OS)</span>
          </div>
          <div className="flex items-center gap-2">
            {isClosed && onReopenTicket && (
              <button
                type="button"
                onClick={() => setShowReopenBox((prev) => !prev)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold rounded-lg transition-colors shadow-sm"
                title="Gerar nova OS de Retorno/Garantia vinculada a este protocolo sem alterar o documento assinado"
              >
                <RotateCcw size={14} /> Reabrir (OS Retorno)
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyTrackingLink}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors shadow-sm ${
                copiedLink
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
              }`}
              title="Copiar link direto de acompanhamento desta OS"
            >
              {copiedLink ? <Check size={14} /> : <Link2 size={14} />}
              <span className="hidden sm:inline">{copiedLink ? 'Copiado!' : 'Copiar Link'}</span>
            </button>
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg transition-colors shadow-sm"
            >
              <Printer size={14} /> Imprimir / Salvar PDF
            </button>
            <button
              onClick={onClose}
              className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Painel Inline de Reabertura via OS de Retorno/Garantia Vinculada (Padrão ITIL) */}
        {isClosed && onReopenTicket && showReopenBox && (
          <div className="bg-amber-50 border-b border-amber-200 px-6 py-4 space-y-3 print:hidden animate-fadeIn">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                  <RotateCcw size={14} className="text-amber-600" />
                  Gerar OS de Retorno / Garantia Vinculada à {ticket.protocol}
                </h4>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  A OS original permanecerá intacta para auditoria e assinatura. Uma nova OS prioritária será aberta com todos os dados da escola e patrimônio pré-preenchidos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReopenBox(false)}
                className="text-amber-700 hover:text-amber-950 p-1 rounded"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                'Defeito retornou após manutenção (Garantia)',
                'Problema persistiu após testes na escola',
                'Reabertura de OS cancelada anteriormente'
              ].map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setReopenReason(opt)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                    reopenReason === opt
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-100'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="Descreva o motivo da reabertura / retorno (mínimo 5 caracteres)..."
                className="flex-1 text-xs p-2 border border-amber-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <button
                type="button"
                disabled={reopenReason.trim().length < 5}
                onClick={() => {
                  onReopenTicket(ticket, reopenReason.trim());
                  setReopenReason('');
                  setShowReopenBox(false);
                }}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white rounded-lg text-xs font-bold shadow-xs transition-colors shrink-0"
              >
                Gerar OS de Retorno
              </button>
            </div>
          </div>
        )}

        {/* Conteúdo imprimível da OS */}
        <div id="printable-os" className="printable-document p-8 overflow-y-auto space-y-6 text-slate-800 bg-white">
          {/* Cabeçalho Oficial HelpTech */}
          <div className="pb-6 border-b-2 border-slate-900/20">
            <div className="flex flex-col sm:flex-row items-center justify-center gap-5 mb-4">
              <img
                src="/helptech-logo.png"
                alt="Help Tech Info Logo"
                className="h-24 w-auto object-contain rounded-lg shadow-xs border border-slate-200"
              />
              <div className="text-center sm:text-left space-y-0.5">
                <h2 className="text-xl font-black text-slate-900 tracking-tight uppercase">
                  HELP TECH INFO
                </h2>
                <p className="text-xs font-semibold text-slate-700">
                  CNPJ: 44.761.507/0001-33 &bull; Inscrição Estadual: 08.106.375/001-11
                </p>
                <p className="text-xs font-semibold text-slate-700">
                  Fone: (61) 99214-4732 / 99229-5814
                </p>
                <p className="text-xs text-slate-600">
                  Endereço: Quadra 317 casa 28 Del Lago II &bull; Bairro: Itapoã &bull; Cidade: Brasília-DF
                </p>
              </div>
            </div>

            <div className="text-center pt-3 border-t border-slate-200">
              <h1 className="text-lg font-black text-slate-900 uppercase tracking-tight">
                ORDEM DE SERVIÇO & TERMO DE CONFORMIDADE TÉCNICA
              </h1>
              <div className="mt-2 flex items-center justify-center gap-6 text-xs">
                <span className="font-mono font-bold bg-slate-100 px-3 py-1 rounded border border-slate-300">
                  Protocolo: {ticket.protocol}
                </span>
                <span className="text-slate-600">
                  Emissão: {new Date(ticket.created_at).toLocaleDateString('pt-BR')} às{' '}
                  {new Date(ticket.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>
          </div>

          {/* Dados da Unidade Escolar e Solicitante */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Unidade Escolar</div>
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <Building2 size={16} className="text-blue-600" />
                {ticket.school_name}
              </div>
              <div className="text-xs text-slate-600 flex items-center gap-1.5">
                <MapPin size={14} className="text-slate-400" />
                {ticket.school_address} • Coordenação Regional: <strong className="text-slate-800">{ticket.cre_name}</strong>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Solicitante Responsável</div>
              <div className="font-bold text-slate-900">
                {ticket.requester_name} ({ticket.requester_role})
              </div>
              <div className="text-xs text-slate-600 flex items-center gap-1.5">
                <Phone size={14} className="text-slate-400" />
                {ticket.requester_phone}
              </div>
            </div>
          </div>

          {/* Dados do Defeito e Chamado */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b pb-1">
              1. Detalhamento da Ocorrência Técnica
            </h2>
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-slate-500">Categoria:</span>{' '}
                <strong className="text-slate-900">{ticket.category_name}</strong>
              </div>
              <div>
                <span className="text-slate-500">Nível de Urgência:</span>{' '}
                <span className="font-bold uppercase text-amber-700">{ticket.urgency_level}</span>
              </div>
              {ticket.equipment_patrimony && (
                <div className="col-span-2">
                  <span className="text-slate-500">Nº de Patrimônio do Equipamento:</span>{' '}
                  <strong className="font-mono text-slate-800">{ticket.equipment_patrimony}</strong>
                </div>
              )}
            </div>
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-700 leading-relaxed">
              <strong>Descrição do Problema:</strong> {ticket.description}
            </div>
          </div>

          {/* Informações do Técnico Responsável e Atendimento */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b pb-1">
              2. Equipe Técnica e Execução de Campo
            </h2>
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-slate-500">Técnico Credenciado:</span>{' '}
                <strong className="text-slate-900">{ticket.assigned_technician_name || 'Equipe Central'}</strong>
              </div>
              <div>
                <span className="text-slate-500">Check-in Presencial:</span>{' '}
                <span className="font-mono text-emerald-700 font-semibold">
                  {ticket.arrived_at
                    ? new Date(ticket.arrived_at).toLocaleString('pt-BR')
                    : 'Não registrado'}
                </span>
              </div>
            </div>

            {ticket.completion && (
              <div className="p-3 bg-emerald-50/60 rounded-lg border border-emerald-200 text-xs text-emerald-950 space-y-1">
                <strong>Parecer e Resumo dos Serviços Executados:</strong>
                <p className="leading-relaxed">{ticket.completion.service_summary}</p>
              </div>
            )}
          </div>

          {/* Orçamento se houver */}
          {ticket.quote && (
            <div className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b pb-1">
                3. Prestação de Contas & Peças Aplicadas
              </h2>
              <table className="w-full text-xs text-left border border-slate-200 rounded-lg overflow-hidden">
                <thead className="bg-slate-100 text-slate-600 font-semibold">
                  <tr>
                    <th className="p-2">Tipo</th>
                    <th className="p-2">Item / Especificação</th>
                    <th className="p-2 text-center">Qtd</th>
                    <th className="p-2 text-right">Unitário</th>
                    <th className="p-2 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {ticket.quote.items.map((item) => (
                    <tr key={item.id}>
                      <td className="p-2 capitalize font-medium">{item.item_type}</td>
                      <td className="p-2">{item.item_name}</td>
                      <td className="p-2 text-center">{item.quantity}</td>
                      <td className="p-2 text-right">
                        R$ {item.unit_price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="p-2 text-right font-semibold">
                        R$ {item.subtotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-50 font-bold">
                  <tr>
                    <td colSpan={4} className="p-2 text-right">
                      Valor Total Homologado:
                    </td>
                    <td className="p-2 text-right text-blue-700">
                      R$ {ticket.quote.total_amount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {/* Histórico de Alterações, Notas & Linha do Tempo da OS */}
          <div className="space-y-3 pt-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b pb-1 flex items-center justify-between">
              <span>4. Histórico de Alterações, Notas & Linha do Tempo</span>
              <span className="text-[10px] text-blue-600 font-semibold lowercase">
                {ticket.history?.length || 0} registro(s)
              </span>
            </h2>

            {/* Inserir Nova Nota (bloqueado para chamados já encerrados) */}
            {onAddNote && ticket.status !== 'concluido' && ticket.status !== 'cancelado' ? (
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2 print:hidden">
                <label className="text-[11px] font-bold text-slate-700 block">
                  Adicionar Nova Nota / Despacho / Parecer Administrativo:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newNote.trim()) {
                        e.preventDefault();
                        onAddNote(newNote.trim());
                        setNewNote('');
                      }
                    }}
                    placeholder="Digite uma nota sobre o chamado ou status..."
                    className="flex-1 text-xs p-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newNote.trim()) {
                        onAddNote(newNote.trim());
                        setNewNote('');
                      }
                    }}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors shrink-0 shadow-xs"
                  >
                    Gravar Nota
                  </button>
                </div>
              </div>
            ) : (ticket.status === 'concluido' || ticket.status === 'cancelado') ? (
              <div className="bg-slate-100/80 px-3 py-2 rounded-xl border border-slate-200 text-[11px] text-slate-500 print:hidden">
                Chamado encerrado ({ticket.status === 'concluido' ? 'Concluído' : 'Cancelado'}) — inserção de novas notas bloqueada para preservação do registro de auditoria.
              </div>
            ) : null}

            {/* Linha do Tempo */}
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1 print-expand-scroll">
              {ticket.history && ticket.history.length > 0 ? (
                ticket.history.map((h, idx) => (
                  <div key={h.id || idx} className="print-avoid-break p-2.5 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-1.5 font-bold text-slate-800">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                        <span>{h.author_name}</span>
                        <span className="text-[10px] text-slate-400 font-normal">({h.author_role})</span>
                      </div>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {new Date(h.created_at).toLocaleString('pt-BR')}
                      </span>
                    </div>

                    {h.from_status && h.to_status && h.from_status !== h.to_status && (
                      <div className="text-[11px] text-slate-600 font-semibold">
                        Etapa alterada: <span className="text-slate-500 line-through">{h.from_status}</span> &rarr; <span className="text-blue-700">{h.to_status}</span>
                      </div>
                    )}

                    {h.technician_name && (
                      <div className="text-[11px] text-slate-600">
                        Técnico atribuído: <strong>{h.technician_name}</strong>
                      </div>
                    )}

                    {h.note && (
                      <div className="text-[11px] text-slate-800 bg-white p-2 rounded-lg border border-slate-150 leading-relaxed font-sans">
                        &ldquo;{h.note}&rdquo;
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-500 italic text-center">
                  Chamado aberto em {new Date(ticket.created_at).toLocaleString('pt-BR')}. Nenhuma alteração registrada até o momento.
                </div>
              )}
            </div>
          </div>

          {/* Assinatura Digital do Gestor */}
          <div className="print-avoid-break pt-4 border-t-2 border-slate-900/20">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              5. Homologação e Assinatura Digital do Gestor Escolar
            </h2>

            {ticket.completion ? (
              <div className="flex flex-col md:flex-row items-center justify-between gap-6 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="space-y-1 text-xs">
                  <div className="flex items-center gap-1.5 text-emerald-700 font-bold">
                    <CheckCircle2 size={16} /> Serviço Atestado e Concluído
                  </div>
                  <div className="text-slate-800">
                    <strong>Responsável:</strong> {ticket.completion.school_representative_name}
                  </div>
                  <div className="text-slate-600">
                    <strong>Matrícula / Vínculo Institucional:</strong>{' '}
                    {ticket.completion.school_representative_doc
                      ? ticket.completion.school_representative_doc.replace(/(\d{3})\.\d{3}\.\d{3}-(\d{2})/, '$1.***.***-$2')
                      : 'Homologado no ato da visita'}
                  </div>
                  <div className="text-slate-500 text-[11px] flex items-center gap-1">
                    <Calendar size={12} />
                    Data da assinatura: {new Date(ticket.completion.completed_at).toLocaleString('pt-BR')}
                  </div>
                </div>

                {/* Traçado da Assinatura SVG */}
                <div className="bg-white p-3 rounded-lg border border-slate-300 w-64 flex flex-col items-center">
                  <div className="w-full h-20 flex items-center justify-center overflow-hidden">
                    {ticket.completion.signature_svg?.trim().startsWith('<svg') ? (
                      <div
                        className="w-full h-full flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
                        dangerouslySetInnerHTML={{ __html: ticket.completion.signature_svg }}
                      />
                    ) : (
                      <svg viewBox="0 0 450 160" className="w-full h-full stroke-slate-900 fill-none stroke-[2.5]">
                        <path
                          d={ticket.completion.signature_svg}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </div>
                  <div className="w-full border-t border-slate-400 mt-1 pt-1 text-[10px] text-center text-slate-500">
                    Assinatura Eletrônica Homologada
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
                Ordem de serviço em andamento. A assinatura digital será coletada presencialmente pelo técnico no encerramento do chamado.
              </div>
            )}
          </div>

          {/* Rodapé de autenticidade */}
          <div className="print-avoid-break pt-4 text-center text-[10px] text-slate-500 border-t border-slate-200 flex flex-col sm:flex-row justify-between items-center gap-2">
            <span>Token de Autenticidade: <strong className="font-mono text-slate-700">{ticket.tracking_token}</strong></span>
            <span>HELP TECH INFO &bull; CNPJ: 44.761.507/0001-33 &bull; Fone: (61) 99214-4732 / 99229-5814</span>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};

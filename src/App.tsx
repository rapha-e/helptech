import React, { useState, useEffect, useMemo, Suspense, lazy } from 'react';
import { useAppStore } from './lib/store';
import type { Ticket } from './data/seedData';
import type { AuthUserProfile, UserRole } from './lib/authService';
import { getStoredSession, signOut } from './lib/authService';
import { ToastContainer } from './components/ToastContainer';
import { GlobalCommandPalette } from './components/GlobalCommandPalette';
import { calculateTicketSla } from './lib/slaEngine';
import { toast } from './lib/toast';
import {
  Building2,
  Smartphone,
  ShieldCheck,
  Lock,
  User,
  RefreshCw,
  LogIn,
  LogOut,
  Search,
  Bell,
  Clock,
  AlertTriangle
} from 'lucide-react';

// Code-splitting via React.lazy para máxima performance em conexões móveis e carregamento instantâneo
const SchoolPortal = lazy(() =>
  import('./components/SchoolPortal').then((m) => ({ default: m.SchoolPortal }))
);
const TechFieldPWA = lazy(() =>
  import('./components/TechFieldPWA').then((m) => ({ default: m.TechFieldPWA }))
);
const CentralAdminDashboard = lazy(() =>
  import('./components/CentralAdminDashboard').then((m) => ({ default: m.CentralAdminDashboard }))
);
const TicketOSModal = lazy(() =>
  import('./components/TicketOSModal').then((m) => ({ default: m.TicketOSModal }))
);
const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);

const ViewSkeletonFallback: React.FC = () => (
  <div className="w-full py-16 flex flex-col items-center justify-center space-y-4 animate-pulse">
    <div className="w-12 h-12 rounded-2xl bg-blue-100 flex items-center justify-center text-blue-600">
      <RefreshCw size={24} className="animate-spin" />
    </div>
    <div className="text-center space-y-1.5">
      <div className="h-4 w-44 bg-slate-200 rounded-md mx-auto" />
      <div className="h-3 w-32 bg-slate-100 rounded-md mx-auto" />
    </div>
  </div>
);

export const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<AuthUserProfile | null>(() => {
    return getStoredSession();
  });

  // O perfil Escola é o padrão aberto do sistema para qualquer visitante (ou link direto view=tecnico)
  const [activeViewRole, setActiveViewRole] = useState<UserRole>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('view') === 'tecnico' && currentUser && (currentUser.role === 'ROLE_TECH' || currentUser.role === 'ROLE_ADMIN')) {
        return 'ROLE_TECH';
      }
    } catch {
      // ignora erro de URL
    }
    return currentUser?.role || 'ROLE_SCHOOL';
  });

  const [showAuthModal, setShowAuthModal] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('view') === 'tecnico' && (!currentUser || (currentUser.role !== 'ROLE_TECH' && currentUser.role !== 'ROLE_ADMIN'))) {
        return true;
      }
    } catch {
      // ignora
    }
    return false;
  });
  const [viewingOsTicket, setViewingOsTicket] = useState<Ticket | null>(null);
  const [showCommandPalette, setShowCommandPalette] = useState<boolean>(false);
  const [showAlertsPopover, setShowAlertsPopover] = useState<boolean>(false);

  // Fecha o sininho de alertas ao clicar fora ou pressionar Esc
  useEffect(() => {
    if (!showAlertsPopover) return;
    const close = () => setShowAlertsPopover(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowAlertsPopover(false);
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [showAlertsPopover]);

  // Atalho global Ctrl+K / Cmd+K ou '/' para Busca Instantânea
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((prev) => !prev);
        return;
      }
      if (e.key === '/' && !showCommandPalette) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !(e.target as HTMLElement)?.isContentEditable) {
          e.preventDefault();
          setShowCommandPalette(true);
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [showCommandPalette]);

  const {
    tickets,
    technicians,
    systemUsers,
    schools,
    categories,
    regions,
    remoteStatus,
    isSyncing,
    refreshData,
    createTicket,
    acceptTicket,
    refuseTicket,
    checkInTechnician,
    submitQuote,
    decideQuote,
    completeTicket,
    scheduleVisit,
    setWaitingParts,
    setWaitingThirdParty,
    resumeService,
    manualDispatch,
    updateTicketAdmin,
    addTicketNote,
    reopenTicketAsLinkedOS,
    createTechnician,
    updateTechnician,
    deleteTechnician,
    toggleTechnicianStatus,
    createSystemUser,
    updateSystemUser,
    deleteSystemUser,
    toggleSystemUserActive,
    resetDatabase,
    inventory,
    updateInventoryQuantity,
    addInventoryItem,
    updateInventoryItem,
    deleteInventoryItem,
    submitTicketCsat
  } = useAppStore();

  const handleUserChange = (user: AuthUserProfile | null) => {
    setCurrentUser(user);
    if (user?.role) {
      try {
        const params = new URLSearchParams(window.location.search);
        if (params.get('view') === 'tecnico' && (user.role === 'ROLE_TECH' || user.role === 'ROLE_ADMIN')) {
          setActiveViewRole('ROLE_TECH');
          return;
        }
      } catch {
        // ignora
      }
      setActiveViewRole(user.role);
    }
  };

  const handleLogout = async () => {
    await signOut();
    setCurrentUser(null);
    setActiveViewRole('ROLE_SCHOOL');
  };

  // Alertas operacionais em tempo real para o sininho do cabeçalho (Admin / Técnico)
  const realtimeAlerts = useMemo(() => {
    const items: { id: string; kind: 'sla' | 'quote' | 'unassigned'; label: string; ticket: Ticket }[] = [];
    for (const t of tickets) {
      if (t.status === 'concluido' || t.status === 'cancelado') continue;
      const sla = calculateTicketSla(t);
      if (sla.status === 'estourado' || sla.status === 'em_risco') {
        items.push({
          id: `sla-${t.id}`,
          kind: 'sla',
          label: `SLA ${sla.status === 'estourado' ? 'Estourado' : 'em Risco'}`,
          ticket: t
        });
      } else if (t.status === 'aguardando_orcamento' && t.quote?.status === 'pendente') {
        items.push({
          id: `qt-${t.id}`,
          kind: 'quote',
          label: 'Orçamento pendente',
          ticket: t
        });
      } else if (t.status === 'aberto' && !t.assigned_technician_id) {
        items.push({
          id: `un-${t.id}`,
          kind: 'unassigned',
          label: 'Sem técnico atribuído',
          ticket: t
        });
      }
    }
    return items;
  }, [tickets]);

  const handleSelectTab = (tab: UserRole) => {
    if (tab === 'ROLE_SCHOOL') {
      setActiveViewRole('ROLE_SCHOOL');
      return;
    }

    if (tab === 'ROLE_TECH') {
      if (!currentUser || (currentUser.role !== 'ROLE_TECH' && currentUser.role !== 'ROLE_ADMIN')) {
        setShowAuthModal(true);
      } else {
        setActiveViewRole('ROLE_TECH');
      }
      return;
    }

    if (tab === 'ROLE_ADMIN') {
      if (!currentUser || currentUser.role !== 'ROLE_ADMIN') {
        setShowAuthModal(true);
      } else {
        setActiveViewRole('ROLE_ADMIN');
      }
      return;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 text-slate-800">

      {/* HEADER INSTITUCIONAL GLOBAL (OFFWHITE HARMONIZADO COM A PÁGINA) */}
      <header className="bg-[#f8f9fb]/95 backdrop-blur-md text-slate-800 border-b border-slate-200/90 sticky top-0 z-40 shadow-2xs">
        <div className="w-full px-3 sm:px-5 lg:px-6 py-2 flex flex-col md:flex-row items-center justify-between gap-2.5">
          {/* Marca / Identidade */}
          <div className="flex items-center gap-3">
            <img
              src="/helptech-logo.png"
              alt="HelpTech Informática"
              className="w-11 h-11 rounded-xl object-contain bg-white border border-slate-200 shadow-xs shrink-0"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-extrabold text-base tracking-tight text-slate-900">
                  HelpTech Informática
                </h1>
                <span className="text-[10px] bg-blue-50 text-blue-700 font-bold px-2 py-0.5 rounded border border-blue-200">
                  v2.0 Master
                </span>
                <button
                  onClick={() => refreshData()}
                  title="Clique para sincronizar os dados do sistema"
                  className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border transition-all ${
                    remoteStatus === 'conectado'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                  }`}
                >
                  <RefreshCw size={10} className={isSyncing ? 'animate-spin' : ''} />
                  <span>{remoteStatus === 'conectado' ? 'Online' : 'Local'}</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Service Desk & Field Service Inteligente
              </p>
            </div>
          </div>

          {/* NAVEGAÇÃO DE MÓDULOS (ESCOLA ABERTA / TÉCNICO & CENTRAL RESTRITOS) */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Sininho de Alertas em Tempo Real (Controladoria / Técnico) */}
            {currentUser && (currentUser.role === 'ROLE_ADMIN' || currentUser.role === 'ROLE_TECH') && (
              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAlertsPopover((prev) => !prev);
                  }}
                  className={`relative p-2 rounded-xl border transition-all shadow-2xs ${
                    realtimeAlerts.length > 0
                      ? 'bg-white hover:bg-amber-50 border-amber-300 text-amber-700'
                      : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-500'
                  }`}
                  title="Alertas operacionais em tempo real"
                  aria-label="Alertas operacionais"
                >
                  <Bell size={15} />
                  {realtimeAlerts.length > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-600 text-white text-[9.5px] font-extrabold flex items-center justify-center shadow-xs">
                      {realtimeAlerts.length > 9 ? '9+' : realtimeAlerts.length}
                    </span>
                  )}
                </button>

                {showAlertsPopover && (
                  <div className="absolute right-0 top-11 z-50 w-80 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-fadeIn">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Bell size={13} className="text-blue-600" />
                        Alertas Operacionais ({realtimeAlerts.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAlertsPopover(false)}
                        className="text-[11px] text-slate-400 hover:text-slate-700 font-semibold"
                      >
                        Fechar
                      </button>
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                      {realtimeAlerts.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-400">
                          Tudo em dia! Nenhum chamado sem técnico ou com SLA em risco.
                        </div>
                      ) : (
                        realtimeAlerts.slice(0, 8).map((al) => (
                          <button
                            key={al.id}
                            type="button"
                            onClick={() => {
                              setViewingOsTicket(al.ticket);
                              setShowAlertsPopover(false);
                            }}
                            className="w-full text-left px-3.5 py-2.5 hover:bg-blue-50/50 transition-colors flex items-start gap-2.5"
                          >
                            <div
                              className={`mt-0.5 p-1.5 rounded-lg shrink-0 ${
                                al.kind === 'sla'
                                  ? 'bg-rose-100 text-rose-600'
                                  : al.kind === 'quote'
                                  ? 'bg-amber-100 text-amber-600'
                                  : 'bg-blue-100 text-blue-600'
                              }`}
                            >
                              {al.kind === 'sla' ? <Clock size={12} /> : <AlertTriangle size={12} />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono text-[11px] font-bold text-blue-700">
                                  {al.ticket.protocol}
                                </span>
                                <span
                                  className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-full ${
                                    al.kind === 'sla'
                                      ? 'bg-rose-50 text-rose-700'
                                      : al.kind === 'quote'
                                      ? 'bg-amber-50 text-amber-700'
                                      : 'bg-blue-50 text-blue-700'
                                  }`}
                                >
                                  {al.label}
                                </span>
                              </div>
                              <div className="text-[11px] font-semibold text-slate-800 truncate">
                                {al.ticket.school_name}
                              </div>
                              <div className="text-[10px] text-slate-500 truncate">
                                {al.ticket.title}
                              </div>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Botão de Busca Global Rápida (Ctrl+K) */}
            <button
              type="button"
              onClick={() => setShowCommandPalette(true)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200 shadow-2xs text-xs transition-all"
              title="Busca global instantânea (Ctrl+K ou /)"
            >
              <Search size={13} className="text-blue-600" />
              <span className="hidden lg:inline">Busca rápida...</span>
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono bg-slate-100 text-slate-500 rounded border border-slate-200">
                Ctrl+K
              </kbd>
            </button>

            <div className="flex items-center gap-1 bg-slate-200/70 p-1 rounded-2xl border border-slate-200/80">
              <button
                type="button"
                onClick={() => handleSelectTab('ROLE_SCHOOL')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  activeViewRole === 'ROLE_SCHOOL'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                }`}
                title="Acesso Público para Abertura e Consulta de Chamados"
              >
                <Building2 size={14} />
                <span>Escola (Aberto)</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab('ROLE_TECH')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  activeViewRole === 'ROLE_TECH'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                }`}
                title="Área do Técnico de Campo"
              >
                <Smartphone size={14} />
                <span>Técnico</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab('ROLE_ADMIN')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  activeViewRole === 'ROLE_ADMIN'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                }`}
                title="Painel de Gestão e Controladoria HelpTech"
              >
                <ShieldCheck size={14} />
                <span>Controladoria</span>
              </button>
            </div>

            {/* IDENTIFICAÇÃO DO USUÁRIO & BOTÃO SAIR */}
            {currentUser ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowAuthModal(true)}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-white hover:bg-slate-50 text-xs text-slate-700 border border-slate-200 transition-all shadow-2xs"
                  title="Detalhes da Sessão Ativa"
                >
                  <div className="w-5 h-5 rounded-full bg-blue-600 flex items-center justify-center text-[10px] font-bold text-white shrink-0">
                    <User size={12} />
                  </div>
                  <div className="text-left hidden sm:block">
                    <div className="font-bold text-[11px] text-slate-900 leading-tight truncate max-w-[130px]">
                      {currentUser.name}
                    </div>
                    <div className="text-[9.5px] text-slate-500 truncate max-w-[130px]">
                      {currentUser.role === 'ROLE_ADMIN'
                        ? 'Controladoria HelpTech'
                        : currentUser.role === 'ROLE_TECH'
                        ? 'Técnico de Campo'
                        : 'Gestor Escolar'}
                    </div>
                  </div>
                </button>

                {/* BOTÃO EXPLICITO DE SAIR DO SISTEMA (LOGOUT) */}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-xs font-bold transition-colors shadow-2xs"
                  title="Encerrar sessão de forma segura"
                >
                  <LogOut size={13} />
                  <span className="hidden sm:inline">Sair</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors shadow"
                title="Acessar Área Restrita (Técnico / Central)"
              >
                <LogIn size={13} />
                <span>Entrar no Sistema</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ÁREA DE CONTEÚDO PRINCIPAL (100% FLUIDA SEM MARGENS OCIOSAS) */}
      <main className="flex-1 w-full px-3 sm:px-5 lg:px-6 py-3">
        <Suspense fallback={<ViewSkeletonFallback />}>
          {/* MÓDULO 1: UNIDADES ESCOLARES (100% PÚBLICO E ABERTO) */}
          {activeViewRole === 'ROLE_SCHOOL' && (
            <SchoolPortal
              schools={schools}
              categories={categories}
              regions={regions}
              tickets={tickets}
              onCreateTicket={createTicket}
              onDecideQuote={decideQuote}
              onViewOS={(ticket) => setViewingOsTicket(ticket)}
              onSubmitCsat={submitTicketCsat}
            />
          )}

          {/* MÓDULO 2: TÉCNICO DE CAMPO (PWA MOBILE) */}
          {activeViewRole === 'ROLE_TECH' && (
            currentUser && (currentUser.role === 'ROLE_TECH' || currentUser.role === 'ROLE_ADMIN') ? (
              <TechFieldPWA
                technicians={technicians}
                tickets={tickets}
                schools={schools}
                onAcceptTicket={acceptTicket}
                onRefuseTicket={refuseTicket}
                onCheckIn={checkInTechnician}
                onSubmitQuote={submitQuote}
                onDecideQuote={decideQuote}
                onCompleteTicket={completeTicket}
                onScheduleVisit={scheduleVisit}
                onSetWaitingParts={setWaitingParts}
                onSetWaitingThirdParty={setWaitingThirdParty}
                onResumeService={resumeService}
                onAddTicketNote={addTicketNote}
                onViewOS={(ticket) => setViewingOsTicket(ticket)}
              />
            ) : (
              <div className="max-w-md mx-auto my-14 bg-white p-8 rounded-3xl border border-slate-200 shadow-xl text-center space-y-4 animate-fadeIn">
                <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-3xl flex items-center justify-center mx-auto shadow-inner">
                  <Smartphone size={32} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">Área do Técnico de Campo</h3>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">
                    A visualização do PWA de atendimento e ordens de serviço requer identificação do técnico HelpTech.
                  </p>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAuthModal(true)}
                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors shadow flex items-center justify-center gap-2"
                  >
                    <LogIn size={15} /> Entrar como Técnico de Campo
                  </button>
                </div>
              </div>
            )
          )}

          {/* MÓDULO 3: CONTROLADORIA & CENTRAL (KANBAN, GESTÃO & AUDITORIA) */}
          {activeViewRole === 'ROLE_ADMIN' && (
            currentUser && currentUser.role === 'ROLE_ADMIN' ? (
              <CentralAdminDashboard
                tickets={tickets}
                technicians={technicians}
                systemUsers={systemUsers}
                schools={schools}
                regions={regions}
                categories={categories}
                onManualDispatch={manualDispatch}
                onAdminUpdateTicket={updateTicketAdmin}
                onAddTicketNote={addTicketNote}
                onDecideQuote={decideQuote}
                onViewOS={(ticket) => setViewingOsTicket(ticket)}
                onCreateTechnician={createTechnician}
                onUpdateTechnician={updateTechnician}
                onDeleteTechnician={deleteTechnician}
                onToggleTechnicianStatus={toggleTechnicianStatus}
                onCreateSystemUser={createSystemUser}
                onUpdateSystemUser={updateSystemUser}
                onDeleteSystemUser={deleteSystemUser}
                onToggleSystemUserActive={toggleSystemUserActive}
                onResetDatabase={resetDatabase}
                inventory={inventory}
                onUpdateInventoryQuantity={updateInventoryQuantity}
                onAddInventoryItem={addInventoryItem}
                onUpdateInventoryItem={updateInventoryItem}
                onDeleteInventoryItem={deleteInventoryItem}
              />
            ) : (
              <div className="max-w-md mx-auto my-14 bg-white p-8 rounded-3xl border border-slate-200 shadow-xl text-center space-y-4 animate-fadeIn">
                <div className="w-16 h-16 bg-indigo-100 text-indigo-600 rounded-3xl flex items-center justify-center mx-auto shadow-inner">
                  <Lock size={32} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">Controladoria HelpTech</h3>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">
                    O acesso à visão gerencial, despacho e auditoria exige credencial autorizada de administrador.
                  </p>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAuthModal(true)}
                    className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors shadow flex items-center justify-center gap-2"
                  >
                    <LogIn size={15} /> Entrar como Administrador
                  </button>
                </div>
              </div>
            )
          )}
        </Suspense>
      </main>

      {/* MODAL DE ORDEM DE SERVIÇO OFICIAL SE SELECIONADA */}
      <Suspense fallback={null}>
        {viewingOsTicket && (
          <TicketOSModal
            ticket={tickets.find((t) => t.id === viewingOsTicket.id) || viewingOsTicket}
            onClose={() => setViewingOsTicket(null)}
            onAddNote={
              activeViewRole !== 'ROLE_SCHOOL' &&
              currentUser &&
              (currentUser.role === 'ROLE_ADMIN' || currentUser.role === 'ROLE_TECH')
                ? (note) =>
                    addTicketNote(
                      viewingOsTicket.id,
                      note,
                      currentUser.name,
                      currentUser.role === 'ROLE_ADMIN'
                        ? 'Controladoria HelpTech'
                        : 'Técnico de Campo'
                    )
                : undefined
            }
            onReopenTicket={
              activeViewRole !== 'ROLE_SCHOOL' &&
              currentUser &&
              (currentUser.role === 'ROLE_ADMIN' || currentUser.role === 'ROLE_TECH')
                ? (origTicket, reason) => {
                    const created = reopenTicketAsLinkedOS(origTicket.id, reason);
                    if (created) {
                      setViewingOsTicket(created);
                    }
                    return created;
                  }
                : undefined
            }
          />
        )}

        {/* MODAL DE AUTENTICAÇÃO */}
        {showAuthModal && (
          <AuthModal
            currentUser={currentUser}
            onUserChange={handleUserChange}
            onClose={() => setShowAuthModal(false)}
          />
        )}
      </Suspense>

      {/* BUSCA GLOBAL INSTANTÂNEA (CTRL+K) */}
      <GlobalCommandPalette
        isOpen={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        tickets={tickets}
        technicians={technicians}
        schools={schools}
        onViewOS={(ticket) => setViewingOsTicket(ticket)}
        onSelectRoleTab={handleSelectTab}
        onRefreshData={() => {
          refreshData();
          toast.info('Sincronizando dados do sistema...');
        }}
      />

      {/* SISTEMA GLOBAL DE TOASTS NÃO-BLOQUEANTES */}
      <ToastContainer />

      {/* FOOTER */}
      <footer className="bg-[#f8f9fb] border-t border-slate-200 text-slate-500 py-2.5 text-center text-[11px]">
        <div className="w-full px-3 sm:px-5 lg:px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>HelpTech Informática &bull; Sistema Proprietário de Gestão de Suporte & Field Service</span>
          </div>
          <div>
            Central de Suporte HelpTech: (61) 99229-5814
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;

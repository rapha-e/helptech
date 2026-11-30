import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  FileText,
  Building2,
  Wrench,
  ShieldCheck,
  Smartphone,
  RefreshCw,
  ArrowRight,
  Clock
} from 'lucide-react';
import type { Ticket, Technician, School } from '../data/seedData';
import type { UserRole } from '../lib/authService';

interface GlobalCommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  tickets: Ticket[];
  technicians: Technician[];
  schools: School[];
  onViewOS: (ticket: Ticket) => void;
  onSelectRoleTab: (role: UserRole) => void;
  onRefreshData: () => void;
}

type ResultItem =
  | { kind: 'ticket'; id: string; title: string; subtitle: string; badge: string; ticket: Ticket }
  | { kind: 'tech'; id: string; title: string; subtitle: string; badge: string }
  | { kind: 'school'; id: string; title: string; subtitle: string; badge: string }
  | { kind: 'action'; id: string; title: string; subtitle: string; icon: React.ReactNode; run: () => void };

export const GlobalCommandPalette: React.FC<GlobalCommandPaletteProps> = ({
  isOpen,
  onClose,
  tickets,
  technicians,
  schools,
  onViewOS,
  onSelectRoleTab,
  onRefreshData
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen]);

  const results = useMemo<ResultItem[]>(() => {
    const q = query.trim().toLowerCase();

    const quickActions: ResultItem[] = [
      {
        kind: 'action',
        id: 'act-school',
        title: 'Abrir Portal da Escola',
        subtitle: 'Abertura rápida ou consulta de chamados',
        icon: <Building2 size={15} className="text-blue-600" />,
        run: () => {
          onSelectRoleTab('ROLE_SCHOOL');
          onClose();
        }
      },
      {
        kind: 'action',
        id: 'act-tech',
        title: 'Ir para Área do Técnico de Campo',
        subtitle: 'PWA mobile de atendimento em campo',
        icon: <Smartphone size={15} className="text-emerald-600" />,
        run: () => {
          onSelectRoleTab('ROLE_TECH');
          onClose();
        }
      },
      {
        kind: 'action',
        id: 'act-admin',
        title: 'Ir para Painel da Controladoria',
        subtitle: 'Kanban Multi-CRE, SLA, Técnicos e Relatórios',
        icon: <ShieldCheck size={15} className="text-indigo-600" />,
        run: () => {
          onSelectRoleTab('ROLE_ADMIN');
          onClose();
        }
      },
      {
        kind: 'action',
        id: 'act-sync',
        title: 'Sincronizar Dados Agora',
        subtitle: 'Atualizar chamados, técnicos e estoque',
        icon: <RefreshCw size={15} className="text-slate-600" />,
        run: () => {
          onRefreshData();
          onClose();
        }
      }
    ];

    if (!q) {
      const recentTickets: ResultItem[] = tickets.slice(0, 5).map((t) => ({
        kind: 'ticket',
        id: `t-${t.id}`,
        title: `${t.protocol} — ${t.title}`,
        subtitle: `${t.school_name} • CRE ${t.cre_name}${t.assigned_technician_name ? ` • ${t.assigned_technician_name}` : ''}`,
        badge: t.status.replace(/_/g, ' '),
        ticket: t
      }));
      return [...recentTickets, ...quickActions];
    }

    const matchedTickets: ResultItem[] = tickets
      .filter(
        (t) =>
          t.protocol.toLowerCase().includes(q) ||
          t.school_name.toLowerCase().includes(q) ||
          t.cre_name.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q) ||
          (t.equipment_patrimony || '').toLowerCase().includes(q) ||
          (t.assigned_technician_name || '').toLowerCase().includes(q) ||
          (t.requester_name || '').toLowerCase().includes(q)
      )
      .slice(0, 8)
      .map((t) => ({
        kind: 'ticket',
        id: `t-${t.id}`,
        title: `${t.protocol} — ${t.title}`,
        subtitle: `${t.school_name} • CRE ${t.cre_name}${t.equipment_patrimony ? ` • Patr. ${t.equipment_patrimony}` : ''}`,
        badge: t.status.replace(/_/g, ' '),
        ticket: t
      }));

    const matchedTechs: ResultItem[] = technicians
      .filter(
        (tc) =>
          tc.active !== false &&
          (tc.name.toLowerCase().includes(q) ||
            tc.primary_cre_name.toLowerCase().includes(q) ||
            (tc.email || '').toLowerCase().includes(q))
      )
      .slice(0, 4)
      .map((tc) => ({
        kind: 'tech',
        id: `tc-${tc.id}`,
        title: tc.name,
        subtitle: `CRE Base: ${tc.primary_cre_name} • ${tc.phone}`,
        badge: tc.status === 'disponivel' ? 'Disponível' : tc.status
      }));

    const matchedSchools: ResultItem[] = schools
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.cre_name.toLowerCase().includes(q) ||
          s.address.toLowerCase().includes(q)
      )
      .slice(0, 4)
      .map((s) => ({
        kind: 'school',
        id: `s-${s.id}`,
        title: s.name,
        subtitle: `CRE ${s.cre_name} • ${s.address}`,
        badge: 'Escola'
      }));

    const matchedActions = quickActions.filter(
      (a) => a.title.toLowerCase().includes(q) || a.subtitle.toLowerCase().includes(q)
    );

    return [...matchedTickets, ...matchedTechs, ...matchedSchools, ...matchedActions];
  }, [query, tickets, technicians, schools, onSelectRoleTab, onRefreshData, onClose]);

  const executeItem = useCallback(
    (item: ResultItem) => {
      if (item.kind === 'ticket') {
        onViewOS(item.ticket);
        onClose();
      } else if (item.kind === 'action') {
        item.run();
      } else if (item.kind === 'tech' || item.kind === 'school') {
        onSelectRoleTab('ROLE_ADMIN');
        onClose();
      }
    },
    [onViewOS, onClose, onSelectRoleTab]
  );

  const safeSelectedIndex = results.length > 0 ? Math.min(selectedIndex, results.length - 1) : 0;

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (results.length > 0 ? (prev - 1 + results.length) % results.length : 0));
      } else if (e.key === 'Enter' && results[safeSelectedIndex]) {
        e.preventDefault();
        executeItem(results[safeSelectedIndex]);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, results, safeSelectedIndex, onClose, executeItem]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[9000] bg-slate-950/60 backdrop-blur-xs flex items-start justify-center pt-[10vh] px-3 animate-fadeIn print:hidden"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[75vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 bg-slate-50/70">
          <Search size={18} className="text-blue-600 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Buscar protocolo, escola, técnico, patrimônio ou ação..."
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 outline-none"
          />
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono bg-slate-200 text-slate-600 rounded">
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
            aria-label="Fechar busca"
          >
            <X size={16} />
          </button>
        </div>

        <div className="overflow-y-auto p-2 divide-y divide-slate-100">
          {results.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Nenhum resultado encontrado para &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <div className="space-y-1">
              {results.map((item, idx) => {
                const isSelected = idx === selectedIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => executeItem(item)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center gap-3 transition-colors ${
                      isSelected ? 'bg-blue-50 text-blue-950' : 'hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {item.kind === 'ticket' ? (
                        <FileText size={15} />
                      ) : item.kind === 'tech' ? (
                        <Wrench size={15} />
                      ) : item.kind === 'school' ? (
                        <Building2 size={15} />
                      ) : (
                        item.icon
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold truncate">{item.title}</div>
                      <div className="text-[11px] text-slate-500 truncate">{item.subtitle}</div>
                    </div>
                    {'badge' in item && (
                      <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                        {item.badge}
                      </span>
                    )}
                    {isSelected && <ArrowRight size={14} className="text-blue-600 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[10.5px] text-slate-500">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <Clock size={11} /> Busca instantânea
            </span>
            <span>↑↓ Navegar</span>
            <span>↵ Abrir</span>
          </div>
          <span>Atalho global: Ctrl+K</span>
        </div>
      </div>
    </div>
  );
};

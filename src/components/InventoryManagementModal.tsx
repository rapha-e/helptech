import React, { useState } from 'react';
import { Package, AlertTriangle, Plus, Search, X, Edit, Trash2 } from 'lucide-react';
import type { InventoryItem } from '../data/seedData';
import { toast } from '../lib/toast';

interface InventoryManagementModalProps {
  isOpen: boolean;
  inventory: InventoryItem[];
  onClose: () => void;
  onUpdateQuantity: (id: string, delta: number) => void;
  onAddItem: (item: Omit<InventoryItem, 'id'>) => void;
  onUpdateItem?: (id: string, updates: Partial<InventoryItem>) => void;
  onDeleteItem?: (id: string) => void;
}

export const InventoryManagementModal: React.FC<InventoryManagementModalProps> = ({
  isOpen,
  inventory,
  onClose,
  onUpdateQuantity,
  onAddItem,
  onUpdateItem,
  onDeleteItem
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [confirmDeleteItemId, setConfirmDeleteItemId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    sku: '',
    name: '',
    category: 'hardware' as InventoryItem['category'],
    quantity_in_stock: 10,
    min_stock_alert: 5,
    unit_price: 100,
    unit: 'un' as InventoryItem['unit']
  });

  if (!isOpen) return null;

  const filtered = inventory.filter(
    (item) =>
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const lowStockItems = inventory.filter((item) => item.quantity_in_stock <= item.min_stock_alert);
  const totalValueInStock = inventory.reduce(
    (acc, item) => acc + item.quantity_in_stock * item.unit_price,
    0
  );

  const handleOpenCreate = () => {
    setEditingItemId(null);
    setFormData({
      sku: '',
      name: '',
      category: 'hardware',
      quantity_in_stock: 10,
      min_stock_alert: 5,
      unit_price: 100,
      unit: 'un'
    });
    setShowForm(true);
  };

  const handleOpenEdit = (item: InventoryItem) => {
    setEditingItemId(item.id);
    setFormData({
      sku: item.sku,
      name: item.name,
      category: item.category,
      quantity_in_stock: item.quantity_in_stock,
      min_stock_alert: item.min_stock_alert,
      unit_price: item.unit_price,
      unit: item.unit
    });
    setShowForm(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.sku.trim()) return;

    if (editingItemId) {
      if (onUpdateItem) {
        onUpdateItem(editingItemId, {
          sku: formData.sku.trim().toUpperCase(),
          name: formData.name.trim(),
          category: formData.category,
          quantity_in_stock: Math.max(0, Number(formData.quantity_in_stock) || 0),
          min_stock_alert: Math.max(0, Number(formData.min_stock_alert) || 0),
          unit_price: Math.max(0, Number(formData.unit_price) || 0),
          unit: formData.unit
        });
      } else {
        const current = inventory.find((i) => i.id === editingItemId);
        if (current) {
          onUpdateQuantity(editingItemId, formData.quantity_in_stock - current.quantity_in_stock);
        }
      }
    } else {
      onAddItem({
        sku: formData.sku.trim().toUpperCase(),
        name: formData.name.trim(),
        category: formData.category,
        quantity_in_stock: Math.max(0, Number(formData.quantity_in_stock) || 0),
        min_stock_alert: Math.max(0, Number(formData.min_stock_alert) || 0),
        unit_price: Math.max(0, Number(formData.unit_price) || 0),
        unit: formData.unit
      });
    }

    setShowForm(false);
    setEditingItemId(null);
  };

  const handleDirectQuantityChange = (item: InventoryItem, rawValue: string) => {
    const parsed = parseInt(rawValue, 10);
    const nextQty = Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
    if (onUpdateItem) {
      onUpdateItem(item.id, { quantity_in_stock: nextQty });
    } else {
      onUpdateQuantity(item.id, nextQty - item.quantity_in_stock);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-600/30 text-blue-400 rounded-xl">
              <Package size={20} />
            </div>
            <div>
              <h3 className="font-bold text-sm">Almoxarifado Central & Gestão de Peças (WMS)</h3>
              <p className="text-[11px] text-slate-400">
                Controle completo de estoque (CRUD), ponto de pedido e ajuste rápido digitável
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        {/* Resumo de Estoque */}
        <div className="p-5 border-b bg-slate-50 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3 bg-white border border-slate-200 rounded-xl shadow-xs">
            <span className="text-[10.5px] font-bold text-slate-500 uppercase">Total de Itens</span>
            <div className="text-xl font-extrabold text-slate-900 mt-0.5">{inventory.length} SKUs</div>
          </div>

          <div className="p-3 bg-white border border-amber-200 rounded-xl shadow-xs">
            <span className="text-[10.5px] font-bold text-amber-600 uppercase flex items-center gap-1">
              <AlertTriangle size={12} /> Estoque Baixo (Ponto de Pedido)
            </span>
            <div className="text-xl font-extrabold text-amber-600 mt-0.5">
              {lowStockItems.length} {lowStockItems.length === 1 ? 'item' : 'itens'}
            </div>
          </div>

          <div className="p-3 bg-white border border-blue-200 rounded-xl shadow-xs">
            <span className="text-[10.5px] font-bold text-blue-600 uppercase">Valor em Estoque</span>
            <div className="text-xl font-extrabold text-blue-700 mt-0.5">
              R$ {totalValueInStock.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        {/* Barra de Busca e Ação */}
        <div className="px-5 py-3 border-b flex items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por descrição da peça, categoria ou código SKU..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shrink-0 shadow-xs"
          >
            <Plus size={14} /> Novo Item de Peça
          </button>
        </div>

        {/* Formulário Criar / Editar Item */}
        {showForm && (
          <form onSubmit={handleSave} className="p-4 bg-blue-50/70 border-b space-y-3 animate-fadeIn">
            <div className="flex items-center justify-between">
              <div className="font-bold text-xs text-blue-950">
                {editingItemId ? '✏️ Editar Item do Almoxarifado' : '➕ Cadastrar Novo Item no Almoxarifado'}
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingItemId(null);
                }}
                className="text-slate-400 hover:text-slate-700 text-xs font-bold"
              >
                ✕ Fechar
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="text-[10px] font-bold text-slate-600 block mb-0.5">Código SKU *</label>
                <input
                  type="text"
                  required
                  value={formData.sku}
                  onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                  placeholder="Ex: RED-CAT6-EXT"
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-[10px] font-bold text-slate-600 block mb-0.5">Descrição da Peça / Material *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Ex: Patch Cord CAT6 2.5m Azul"
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-600 block mb-0.5">Categoria</label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value as InventoryItem['category'] })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="hardware">Hardware</option>
                  <option value="rede">Rede</option>
                  <option value="periferico">Periférico</option>
                  <option value="impressao">Impressão</option>
                  <option value="eletrica">Elétrica</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="text-[10px] font-bold text-slate-600 block mb-0.5">Saldo em Estoque</label>
                <input
                  type="number"
                  min={0}
                  value={formData.quantity_in_stock}
                  onChange={(e) => setFormData({ ...formData, quantity_in_stock: parseInt(e.target.value, 10) || 0 })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-600 block mb-0.5">Estoque Mínimo (Alerta)</label>
                <input
                  type="number"
                  min={0}
                  value={formData.min_stock_alert}
                  onChange={(e) => setFormData({ ...formData, min_stock_alert: parseInt(e.target.value, 10) || 0 })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-600 block mb-0.5">Unidade de Medida</label>
                <select
                  value={formData.unit}
                  onChange={(e) => setFormData({ ...formData, unit: e.target.value as InventoryItem['unit'] })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="un">Unidade (un)</option>
                  <option value="m">Metros (m)</option>
                  <option value="kit">Kit (kit)</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-600 block mb-0.5">Preço Unitário (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={formData.unit_price}
                  onChange={(e) => setFormData({ ...formData, unit_price: parseFloat(e.target.value) || 0 })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingItemId(null);
                }}
                className="px-3.5 py-1.5 bg-white border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-xs"
              >
                {editingItemId ? 'Salvar Alterações' : 'Cadastrar Item'}
              </button>
            </div>
          </form>
        )}

        {/* Tabela de Itens */}
        <div className="flex-1 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-bold border-b sticky top-0 z-10">
              <tr>
                <th className="p-3">SKU</th>
                <th className="p-3">Peça / Componente</th>
                <th className="p-3">Categoria</th>
                <th className="p-3 text-center">Saldo</th>
                <th className="p-3 text-right">Preço Unit.</th>
                <th className="p-3 text-center">Ajuste Rápido (Digitável)</th>
                <th className="p-3 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((item) => {
                const isLow = item.quantity_in_stock <= item.min_stock_alert;
                return (
                  <tr key={item.id} className={isLow ? 'bg-amber-50/50' : 'hover:bg-slate-50'}>
                    <td className="p-3 font-mono text-[11px] font-bold text-slate-700">{item.sku}</td>
                    <td className="p-3 font-medium text-slate-900">
                      <div>{item.name}</div>
                      {isLow && (
                        <span className="mt-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded-full inline-flex items-center gap-0.5">
                          <AlertTriangle size={10} /> Abaixo do mínimo ({item.min_stock_alert} {item.unit})
                        </span>
                      )}
                    </td>
                    <td className="p-3">
                      <span className="capitalize text-[11px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                        {item.category}
                      </span>
                    </td>
                    <td className="p-3 text-center font-bold text-sm">
                      <span className={isLow ? 'text-amber-600' : 'text-slate-800'}>
                        {item.quantity_in_stock} {item.unit}
                      </span>
                    </td>
                    <td className="p-3 text-right text-slate-700 font-mono">
                      R$ {item.unit_price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="p-3 text-center">
                      <div className="inline-flex items-center gap-1 border border-slate-300 rounded-lg p-0.5 bg-white shadow-2xs">
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.id, -1)}
                          disabled={item.quantity_in_stock <= 0}
                          className="w-6 h-6 flex items-center justify-center rounded hover:bg-rose-50 disabled:opacity-40 text-rose-600 font-bold transition-colors"
                          title="Dar baixa em 1 unidade"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min={0}
                          value={item.quantity_in_stock}
                          onChange={(e) => handleDirectQuantityChange(item, e.target.value)}
                          className="w-16 text-center text-xs font-mono font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded py-0.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          title="Digite a quantidade diretamente para ajuste rápido"
                        />
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.id, 1)}
                          className="w-6 h-6 flex items-center justify-center rounded hover:bg-emerald-50 text-emerald-600 font-bold transition-colors"
                          title="Dar entrada em 1 unidade"
                        >
                          +
                        </button>
                      </div>
                    </td>
                    <td className="p-3 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(item)}
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title="Editar peça"
                        >
                          <Edit size={14} />
                        </button>
                        {onDeleteItem && (
                          confirmDeleteItemId === item.id ? (
                            <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-lg px-1.5 py-0.5 animate-fadeIn">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteItem(item.id);
                                  setConfirmDeleteItemId(null);
                                  toast.success(`Item "${item.name}" removido do almoxarifado.`);
                                }}
                                className="px-1.5 py-0.5 bg-rose-600 hover:bg-rose-700 text-white rounded text-[10px] font-bold"
                              >
                                Excluir
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteItemId(null)}
                                className="px-1.5 py-0.5 bg-white hover:bg-slate-100 text-slate-600 rounded text-[10px] font-semibold"
                              >
                                Não
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteItemId(item.id)}
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              title="Excluir peça do almoxarifado"
                            >
                              <Trash2 size={14} />
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-slate-400 italic">
                    Nenhuma peça encontrada com os critérios informados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

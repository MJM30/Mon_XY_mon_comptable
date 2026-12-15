import React, { useState, useEffect } from 'react';
import {
  Package,
  Plus,
  Edit3,
  Trash2,
  Upload,
  Image as ImageIcon,
  Clock,
  Lock,
  Search,
  X,
  Save,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getStoredBccExchangeRate,
  subscribeToBccRateUpdates,
} from '../data/accountingMockData';
import {
  ManagedCatalogItem,
  deleteCatalogItem,
  getCompanyCatalog,
  saveCatalogItem,
  subscribeToCatalogUpdates,
} from '../utils/productCatalogStore';

export const Stock: React.FC = () => {
  const { user, activeCompany, activeBranding } = useAuth();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';

  const [bccRate, setBccRate] = useState<number>(getStoredBccExchangeRate);
  const [items, setItems] = useState<ManagedCatalogItem[]>(() =>
    getCompanyCatalog(activeCompany.id, activeCompany.businessSector)
  );
  const [searchQuery, setSearchQuery] = useState('');

  // Modal création / édition (réservé à l'Administrateur)
  const [editingItem, setEditingItem] = useState<ManagedCatalogItem | null>(null);
  const [isNewItem, setIsNewItem] = useState(false);

  useEffect(() => {
    const refresh = () =>
      setItems(getCompanyCatalog(activeCompany.id, activeCompany.businessSector));
    refresh();
    const unsubCat = subscribeToCatalogUpdates(refresh);
    const unsubBcc = subscribeToBccRateUpdates((meta) => setBccRate(meta.rate));
    return () => {
      unsubCat();
      unsubBcc();
    };
  }, [activeCompany.id, activeCompany.businessSector]);

  const openCreateModal = () => {
    if (!isAdmin) return;
    setIsNewItem(true);
    setEditingItem({
      id: Date.now(),
      companyId: activeCompany.id,
      sector: activeCompany.businessSector,
      sku: `PRD-${Math.floor(100 + Math.random() * 900)}`,
      name: '',
      category: 'Catalogue Général',
      unitPrice: 0,
      costPrice: 0,
      stockQuantity: 10,
      isService: false,
      durationMinutes: undefined,
      description: '',
      imageUrl: '',
    });
  };

  const openEditModal = (item: ManagedCatalogItem) => {
    if (!isAdmin) return;
    setIsNewItem(false);
    setEditingItem({ ...item });
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingItem) return;
    if (file.size > 2 * 1024 * 1024) {
      alert('La taille maximale par image est de 2 Mo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEditingItem({ ...editingItem, imageUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !editingItem) return;
    if (!editingItem.name.trim()) {
      alert('Veuillez saisir le nom du produit ou service.');
      return;
    }
    saveCatalogItem({
      ...editingItem,
      companyId: activeCompany.id,
      sector: activeCompany.businessSector,
    });
    setEditingItem(null);
  };

  const handleDelete = (id: number, name: string) => {
    if (!isAdmin) return;
    if (window.confirm(`Supprimer « ${name} » du catalogue ?`)) {
      deleteCatalogItem(id);
    }
  };

  const filteredItems = items.filter((item) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.sku.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      (item.description || '').toLowerCase().includes(q)
    );
  });

  const totalValuationUsd = items.reduce(
    (acc, i) => acc + (i.isService ? 0 : (i.costPrice || i.unitPrice * 0.6) * i.stockQuantity),
    0
  );
  const lowStockCount = items.filter((i) => !i.isService && i.stockQuantity <= 5).length;

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Catalogue Produits, Services & Stocks — {activeCompany.tradeName}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Photos, prix (USD & CDF), descriptifs, durées et quantités synchronisés avec la Caisse POS
          </p>
        </div>

        {isAdmin ? (
          <button
            type="button"
            onClick={openCreateModal}
            className="flex items-center gap-1.5 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-xs hover:opacity-95 transition"
            style={{ backgroundColor: activeBranding.buttonColor || activeBranding.primaryColor }}
          >
            <Plus className="w-4 h-4" />
            <span>Ajouter un produit / service</span>
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-600">
            <Lock className="w-3.5 h-3.5 text-slate-400" />
            <span>Modification réservée à l’Administrateur PME</span>
          </span>
        )}
      </div>

      {/* 3 Cartes KPI */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <span className="text-xs text-slate-500 font-semibold">Valorisation du stock</span>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            ${Math.round(totalValuationUsd).toLocaleString('fr-FR')}
          </div>
          <span className="text-[11px] text-slate-400 mt-1 block">
            ≈ {Math.round(totalValuationUsd * bccRate).toLocaleString('fr-FR')} CDF
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <span className="text-xs text-slate-500 font-semibold">Références actives</span>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {items.length} articles / services
          </div>
          <span className="text-[11px] text-slate-400 mt-1 block">
            Synchronisés avec la Caisse POS
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <span className="text-xs text-slate-500 font-semibold">Alertes stock faible (≤ 5)</span>
          <div className="text-2xl font-extrabold text-amber-600 mt-1">
            {lowStockCount} référence(s)
          </div>
          <span className="text-[11px] text-slate-400 mt-1 block">
            Taux BCC : 1 $ = {bccRate.toLocaleString('fr-FR')} CDF
          </span>
        </div>
      </div>

      {/* Barre de recherche */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Rechercher par nom, SKU, catégorie ou descriptif..."
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-200"
        />
      </div>

      {/* Grille visuelle des Produits & Services avec Images / Photos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredItems.map((item) => (
          <div
            key={item.id}
            className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs flex flex-col justify-between hover:border-slate-300 transition"
          >
            <div>
              {/* Photo / Image du produit (adaptative à tout format) */}
              <div className="h-44 bg-[#F4F5F7] border-b border-slate-100 relative flex items-center justify-center overflow-hidden">
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="w-full h-full object-contain p-2 bg-white"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1.5 text-slate-400">
                    <ImageIcon className="w-8 h-8 stroke-1" />
                    <span className="text-[11px] font-medium">Aucune photo</span>
                  </div>
                )}

                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-white/95 border border-slate-200 text-[10px] font-mono font-bold text-slate-700">
                  {item.sku}
                </span>

                {item.durationMinutes && (
                  <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900/85 text-white text-[10px] font-bold">
                    <Clock className="w-3 h-3" />
                    <span>{item.durationMinutes} min</span>
                  </span>
                )}
              </div>

              {/* Infos Produit */}
              <div className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {item.category}
                    </p>
                    <h3 className="text-sm font-bold text-slate-900 leading-snug mt-0.5">
                      {item.name}
                    </h3>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-base font-extrabold text-slate-900">
                      ${item.unitPrice.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}
                    </p>
                    <p className="text-[10px] font-semibold text-slate-500">
                      {Math.round(item.unitPrice * bccRate).toLocaleString('fr-FR')} CDF
                    </p>
                  </div>
                </div>

                {item.description && (
                  <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                    {item.description}
                  </p>
                )}
              </div>
            </div>

            {/* Pied de carte : Stock + Actions Admin */}
            <div className="px-4 py-3 bg-[#FAFAFA] border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-600 flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-slate-400" />
                {item.isService ? (
                  <span>Prestation de service</span>
                ) : (
                  <span>
                    Stock : <strong>{item.stockQuantity.toLocaleString('fr-FR')}</strong> u.
                  </span>
                )}
              </span>

              {isAdmin && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-[11px] inline-flex items-center gap-1 transition"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Modifier</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id, item.name)}
                    className="p-1.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 text-slate-500 hover:text-rose-600 transition"
                    title="Supprimer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* ================================================================= */}
      {/* MODAL ADMIN : AJOUT / MODIFICATION PRODUIT (PHOTO, PRIX, DURÉE...) */}
      {/* ================================================================= */}
      {isAdmin && editingItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveModal}
            className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {isNewItem ? 'Ajouter un produit / service' : 'Modifier le produit / service'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Administration réservée : Image, Prix, Descriptif, Durée & Stock
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Image & Photo Upload */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                Image / Photo du produit
              </label>
              <div className="flex items-center gap-3">
                <div className="w-20 h-20 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                  {editingItem.imageUrl ? (
                    <img
                      src={editingItem.imageUrl}
                      alt="Aperçu"
                      className="w-full h-full object-contain p-1"
                    />
                  ) : (
                    <ImageIcon className="w-6 h-6 text-slate-300" />
                  )}
                </div>
                <div className="flex-1 space-y-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Importer une photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="url"
                    placeholder="Ou coller l'URL d'une image (https://...)"
                    value={editingItem.imageUrl || ''}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, imageUrl: e.target.value })
                    }
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                  />
                </div>
              </div>
            </div>

            {/* Nom & Catégorie */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Nom du produit ou service *
                </label>
                <input
                  type="text"
                  required
                  value={editingItem.name}
                  onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                  placeholder="Ex: Coupe Prestige, Terminal POS, Plat du jour..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Catégorie</label>
                <input
                  type="text"
                  value={editingItem.category}
                  onChange={(e) => setEditingItem({ ...editingItem, category: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Référence / SKU</label>
                <input
                  type="text"
                  value={editingItem.sku}
                  onChange={(e) => setEditingItem({ ...editingItem, sku: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-800"
                />
              </div>

              {/* Prix & Durée */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Prix de vente ($ USD) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={editingItem.unitPrice}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, unitPrice: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900"
                />
                <p className="text-[10px] text-slate-400 mt-0.5">
                  ≈ {Math.round((editingItem.unitPrice || 0) * bccRate).toLocaleString('fr-FR')} CDF
                </p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Durée (en minutes — optionnel)
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="Ex: 45"
                  value={editingItem.durationMinutes ?? ''}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      durationMinutes: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                />
              </div>

              {/* Quantité & Type Service */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Quantité en stock</label>
                <input
                  type="number"
                  min="0"
                  value={editingItem.stockQuantity}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      stockQuantity: parseInt(e.target.value, 10) || 0,
                    })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                />
              </div>

              <div className="flex items-center pt-5">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={!!editingItem.isService}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, isService: e.target.checked })
                    }
                    className="w-4 h-4 rounded border-slate-300"
                  />
                  <span>Prestation de service (sans stock)</span>
                </label>
              </div>

              {/* Descriptif */}
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Descriptif détaillé</label>
                <textarea
                  rows={3}
                  value={editingItem.description || ''}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, description: e.target.value })
                  }
                  placeholder="Décrivez les caractéristiques, ingrédients, garantie ou détails de la prestation..."
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 shadow-xs hover:opacity-95 transition"
                style={{ backgroundColor: activeBranding.buttonColor || activeBranding.primaryColor }}
              >
                <Save className="w-3.5 h-3.5" />
                <span>Enregistrer</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

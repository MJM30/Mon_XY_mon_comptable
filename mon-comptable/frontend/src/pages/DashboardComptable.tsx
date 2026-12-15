import React, { useState, useEffect, useMemo } from 'react';
import {
  Eye,
  EyeOff,
  Copy,
  Check,
  ShieldCheck,
  ArrowRight,
  ChevronRight,
  Receipt,
  MinusCircle,
  BookOpen,
  Wallet,
  Bell,
  Clock,
  Coins,
  TrendingUp,
  Palette,
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  getStoredBccExchangeRate,
  subscribeToBccRateUpdates,
} from '../data/accountingMockData';
import {
  PresenceMember,
  getCompanyPresenceList,
  subscribeToPresence,
} from '../utils/presenceTracker';

interface ActivityRow {
  id: string;
  title: string;
  subtitle: string;
  category: 'POS' | 'DEPENSE' | 'FACTURE';
  amountUsd: number;
  changeLabel: string;
  isPositive: boolean;
  sparkline: number[];
  route: string;
}

const ACTIVITY_ROWS: ActivityRow[] = [
  {
    id: 'POS-2026-8841',
    title: 'Vente Terminal POS',
    subtitle: 'ETS Congo Tech • M-Pesa',
    category: 'POS',
    amountUsd: 4800,
    changeLabel: '+2.7%',
    isPositive: true,
    sparkline: [12, 18, 15, 22, 19, 28, 25],
    route: '/pos/terminal',
  },
  {
    id: 'FAC-2026-089',
    title: 'Facture Client Payée',
    subtitle: 'Hôtel Pullman • Virement',
    category: 'FACTURE',
    amountUsd: 9500,
    changeLabel: '+4.1%',
    isPositive: true,
    sparkline: [10, 14, 13, 19, 24, 22, 30],
    route: '/factures',
  },
  {
    id: 'DEP-POS-4012',
    title: 'Bon de Sortie Caisse',
    subtitle: 'Carburant Groupe • Cash',
    category: 'DEPENSE',
    amountUsd: 450,
    changeLabel: '-1.2%',
    isPositive: false,
    sparkline: [22, 20, 21, 18, 17, 15, 14],
    route: '/vendeur/depenses',
  },
  {
    id: 'POS-2026-8842',
    title: 'Encaissement Comptoir',
    subtitle: 'Mme Solange Kanku • Orange',
    category: 'POS',
    amountUsd: 1250,
    changeLabel: '+0.8%',
    isPositive: true,
    sparkline: [15, 16, 14, 18, 19, 21, 22],
    route: '/pos/terminal',
  },
];

// Mini courbe SVG monochrome fidèle au modèle
const MiniSparkline: React.FC<{ points: number[] }> = ({ points }) => {
  const max = Math.max(...points);
  const min = Math.min(...points);
  const range = max - min || 1;
  const width = 72;
  const height = 22;

  const pathD = points
    .map((pt, idx) => {
      const x = (idx / (points.length - 1)) * width;
      const y = height - ((pt - min) / range) * (height - 4) - 2;
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible">
      <path
        d={pathD}
        fill="none"
        stroke="#64748b"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const DashboardComptable: React.FC = () => {
  const { user, activeCompany, activeEstablishment, activeBranding } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [hideAmounts, setHideAmounts] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);
  const [activeTab, setActiveTab] = useState<'ALL' | 'POS' | 'DEPENSE'>('ALL');
  const [bccRate, setBccRate] = useState<number>(getStoredBccExchangeRate);

  const companyDomain = activeCompany.email?.split('@')[1] || 'monxy.cd';
  const [presenceMembers, setPresenceMembers] = useState<PresenceMember[]>(() =>
    getCompanyPresenceList(activeCompany.id, companyDomain, user, location.pathname)
  );

  useEffect(() => {
    const unsubscribe = subscribeToBccRateUpdates((meta) => {
      setBccRate(meta.rate);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const refreshPresence = () => {
      setPresenceMembers(
        getCompanyPresenceList(activeCompany.id, companyDomain, user, location.pathname)
      );
    };
    refreshPresence();
    return subscribeToPresence(refreshPresence);
  }, [activeCompany.id, companyDomain, user, location.pathname]);

  const onlineCount = presenceMembers.filter((m) => m.isOnline).length;

  const monthlyRevenue = activeCompany.stats.monthlyRevenue || 39740;
  const monthlyExpenses = activeCompany.stats.monthlyExpenses || 14600;
  const cashBalance = activeCompany.stats.cashBalance || 25140;
  const marginPct =
    monthlyRevenue > 0
      ? Math.max(0, Math.min(100, Math.round(((monthlyRevenue - monthlyExpenses) / monthlyRevenue) * 100)))
      : 0;

  const formatMoney = (usd: number) => {
    if (hideAmounts) return '••••••';
    return `$${usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatFc = (usd: number) => {
    if (hideAmounts) return '•••••••• CDF';
    return `${Math.round(usd * bccRate).toLocaleString('fr-FR')} CDF`;
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(activeCompany.code);
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 1800);
  };

  const filteredRows = useMemo(() => {
    if (activeTab === 'ALL') return ACTIVITY_ROWS;
    return ACTIVITY_ROWS.filter((r) => r.category === activeTab);
  }, [activeTab]);

  const roleDisplayName = useMemo(() => {
    switch (user?.role) {
      case 'ADMIN':
        return 'Administrateur PME';
      case 'ACCOUNTANT':
        return 'Comptable';
      case 'CONTROLLER':
      case 'FINANCE':
        return 'Contrôleur Financier';
      case 'MANAGER':
      case 'SELLER':
      case 'CASHIER':
        return 'Gérant (POS & Caisse)';
      case 'SUPER_ADMIN':
        return 'Super Admin SaaS';
      default:
        return 'Collaborateur';
    }
  }, [user?.role]);

  return (
    <div className="space-y-4 text-slate-800">
      {/* ================================================================= */}
      {/* 1. CARTE PROFIL & IDENTITÉ COMPTE (HAUT DU MODÈLE)                */}
      {/* ================================================================= */}
      <div className="bg-[#F4F5F7] rounded-2xl border border-slate-200/80 p-5 space-y-5">
        {/* Ligne Logo Entreprise + Nom + Boutons */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            {activeBranding.logoUrl ? (
              <div
                className="h-12 sm:h-14 max-w-[160px] px-2 rounded-xl bg-white border-2 shadow-2xs flex items-center justify-center overflow-hidden shrink-0"
                style={{ borderColor: activeBranding.primaryColor }}
              >
                <img
                  src={activeBranding.logoUrl}
                  alt={activeBranding.workspaceName}
                  className="max-h-10 sm:max-h-12 max-w-[144px] w-auto h-auto object-contain"
                />
              </div>
            ) : (
              <div
                className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0 shadow-xs"
                style={{
                  background: `linear-gradient(135deg, ${activeBranding.primaryColor}, ${activeBranding.secondaryColor})`,
                }}
              >
                {activeBranding.logoText || 'XY'}
              </div>
            )}
            <div>
              <p className="text-xs text-slate-500 font-medium">
                Bonjour, {user?.name || 'Dieudonné Kasongo'}
              </p>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {activeBranding.workspaceName}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {(user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN') && (
              <button
                type="button"
                onClick={() => navigate('/admin/white-label')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-white text-xs font-semibold transition shadow-2xs hover:opacity-95"
                style={{ backgroundColor: activeBranding.primaryColor }}
                title="Personnaliser le logo et la couleur de votre entreprise"
              >
                <Palette className="w-3.5 h-3.5" />
                <span>Logo & Couleur</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setHideAmounts((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-xs font-medium text-slate-600 transition shadow-2xs"
            >
              {hideAmounts ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>{hideAmounts ? 'Afficher montants' : 'Masquer montants'}</span>
            </button>
          </div>
        </div>

        {/* 5 Cases d'informations alignées */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* Case 1 : UID Entreprise */}
          <div className="bg-[#F8F9FB] rounded-xl border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] text-slate-400 font-medium">Code PME</p>
              <p className="text-xs font-semibold text-slate-800 truncate mt-0.5">
                {activeCompany.code}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="text-slate-400 hover:text-slate-700 p-1 shrink-0"
              title="Copier le code PME"
            >
              {copiedUid ? <Check className="w-3.5 h-3.5 text-slate-800" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Case 2 : Vérification fiscale */}
          <div className="bg-[#F8F9FB] rounded-xl border border-slate-200/80 px-3.5 py-2.5">
            <p className="text-[10px] text-slate-400 font-medium">Conformité</p>
            <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5 mt-0.5 truncate">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-600 shrink-0" />
              <span className="truncate">SYSCOHADA RDC</span>
            </p>
          </div>

          {/* Case 3 : Rôle actif */}
          <div className="bg-[#F8F9FB] rounded-xl border border-slate-200/80 px-3.5 py-2.5">
            <p className="text-[10px] text-slate-400 font-medium">Compte PME</p>
            <p className="text-xs font-semibold text-slate-800 mt-0.5 truncate">{roleDisplayName}</p>
          </div>

          {/* Case 4 : Taux BCC Live */}
          <div className="bg-[#F8F9FB] rounded-xl border border-slate-200/80 px-3.5 py-2.5">
            <p className="text-[10px] text-slate-400 font-medium">Taux BCC Live</p>
            <p className="text-xs font-semibold text-slate-800 mt-0.5 truncate">
              1 $ = {bccRate.toLocaleString('fr-FR')} CDF
            </p>
          </div>

          {/* Case 5 : Établissement actif */}
          <div className="bg-[#F8F9FB] rounded-xl border border-slate-200/80 px-3.5 py-2.5 col-span-2 sm:col-span-1">
            <p className="text-[10px] text-slate-400 font-medium">Point de vente</p>
            <p className="text-xs font-semibold text-slate-800 mt-0.5 truncate">
              {activeEstablishment.name}
            </p>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 2. CORPS PRINCIPAL BENTO (GAUCHE 8 COLS + DROITE 4 COLS)          */}
      {/* ================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* ==================== COLONNE GAUCHE (8 COLS) ==================== */}
        <div className="lg:col-span-8 space-y-4">
          {/* Ligne supérieure : 2 Cartes côte à côte */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Carte A : Trésorerie Totale ("Total asset") */}
            <div className="bg-[#F4F5F7] rounded-2xl border border-slate-200/80 p-4 space-y-3.5">
              {/* 3 boutons pilules en haut */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/pos/terminal')}
                  className="px-3.5 py-1.5 rounded-full bg-white hover:bg-slate-100 border border-slate-200/90 text-xs font-semibold text-slate-800 transition"
                >
                  Vente POS
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/recettes')}
                  className="px-3.5 py-1.5 rounded-full bg-white hover:bg-slate-100 border border-slate-200/90 text-xs font-semibold text-slate-800 transition"
                >
                  Recettes
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/vendeur/depenses')}
                  className="px-3.5 py-1.5 rounded-full bg-white hover:bg-slate-100 border border-slate-200/90 text-xs font-semibold text-slate-800 transition"
                >
                  Dépense
                </button>
              </div>

              {/* Bloc encadré gris doux pour le montant principal */}
              <div className="bg-slate-200/65 rounded-xl p-4 space-y-3">
                <p className="text-xs font-medium text-slate-500">Trésorerie disponible</p>
                <div>
                  <p className="text-2xl font-bold text-slate-900 tracking-tight">
                    {formatMoney(cashBalance)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 font-medium">
                    ≈ {formatFc(cashBalance)}
                  </p>
                </div>
              </div>
            </div>

            {/* Carte B : Méthodes & Actions Rapides ("Deposit or buy crypto") */}
            <div className="bg-[#F4F5F7] rounded-2xl border border-slate-200/80 p-4 space-y-3">
              <h2 className="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                Opérations rapides de caisse et gestion
              </h2>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => navigate('/pos/terminal')}
                  className="w-full text-left bg-white hover:bg-slate-50 rounded-xl border border-slate-200/80 p-3 flex items-center justify-between gap-3 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-slate-200/80 flex items-center justify-center text-slate-700 shrink-0">
                      <Receipt className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">Encaissement Caisse POS</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        Cash USD, M-Pesa, Orange, Airtel & Reçu 80mm
                      </p>
                    </div>
                  </div>
                  <span className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 shrink-0">
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/vendeur/depenses')}
                  className="w-full text-left bg-white hover:bg-slate-50 rounded-xl border border-slate-200/80 p-3 flex items-center justify-between gap-3 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-slate-200/80 flex items-center justify-center text-slate-700 shrink-0">
                      <MinusCircle className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">Engager une Dépense</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        Bon de Sortie transmis au Comptable en CDF
                      </p>
                    </div>
                  </div>
                  <span className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 shrink-0">
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Carte Basse : Flux & Activités ("Market" style) */}
          <div className="bg-[#F4F5F7] rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Activités & Flux Récents</h2>
              <button
                type="button"
                onClick={() => navigate('/comptabilite/ecritures')}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 inline-flex items-center gap-0.5"
              >
                <span>Voir tout</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Onglets pilules */}
            <div className="flex items-center gap-2 text-xs">
              {(
                [
                  { id: 'ALL', label: 'Récents' },
                  { id: 'POS', label: 'Ventes POS' },
                  { id: 'DEPENSE', label: 'Dépenses' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                    activeTab === t.id
                      ? 'bg-white text-slate-900 shadow-2xs border border-slate-200/80'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Tableau épuré */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[540px] text-xs">
                <thead>
                  <tr className="text-[11px] font-medium text-slate-400 border-b border-slate-200/80">
                    <th className="pb-2.5 pl-2">Opération</th>
                    <th className="pb-2.5">Montant USD</th>
                    <th className="pb-2.5">Variation</th>
                    <th className="pb-2.5">Tendance</th>
                    <th className="pb-2.5 pr-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60">
                  {filteredRows.map((row) => (
                    <tr key={row.id} className="hover:bg-white/70 transition-colors">
                      <td className="py-3 pl-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-slate-200/90 flex items-center justify-center text-slate-700 shrink-0">
                            {row.category === 'DEPENSE' ? (
                              <MinusCircle className="w-4 h-4" />
                            ) : (
                              <Wallet className="w-4 h-4" />
                            )}
                          </div>
                          <div>
                            <p className="font-bold text-slate-900">{row.title}</p>
                            <p className="text-[10px] text-slate-400">{row.subtitle}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3">
                        <span className="font-bold text-slate-900 block">
                          {formatMoney(row.amountUsd)}
                        </span>
                        <span className="text-[10px] text-slate-400">{formatFc(row.amountUsd)}</span>
                      </td>
                      <td className="py-3 font-semibold text-slate-700">{row.changeLabel}</td>
                      <td className="py-3">
                        <MiniSparkline points={row.sparkline} />
                      </td>
                      <td className="py-3 pr-2 text-right">
                        <button
                          type="button"
                          onClick={() => navigate(row.route)}
                          className="px-3 py-1 rounded-full bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 transition"
                        >
                          Ouvrir
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* ==================== COLONNE DROITE (4 COLS) ==================== */}
        <div className="lg:col-span-4 space-y-4">
          {/* Carte 0 : Présence Équipe en Temps Réel */}
          <div className="bg-[#F4F5F7] rounded-2xl border border-slate-200/80 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                <h2 className="text-xs font-bold text-slate-900">Équipe connectée</h2>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-emerald-700">
                {onlineCount}/{presenceMembers.length} en ligne
              </span>
            </div>

            <div className="space-y-2">
              {presenceMembers.map((member) => (
                <div
                  key={member.id}
                  className="bg-white rounded-xl border border-slate-200/70 px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative shrink-0">
                      <span
                        className={`w-7 h-7 rounded-full text-[10px] font-bold flex items-center justify-center ${
                          member.isOnline
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        {member.initials}
                      </span>
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
                          member.isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-slate-900 truncate">
                        {member.name}
                        {member.isCurrentUser && (
                          <span className="ml-1 text-[10px] font-semibold text-emerald-600">(Vous)</span>
                        )}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {member.roleLabel} • {member.isOnline ? member.currentModule : member.lastSeenLabel}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`text-[9px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      member.isOnline
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {member.isOnline ? 'En ligne' : 'Hors ligne'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Carte 1 : Synthèse Exercice ("VIP Lv. 0" style) */}
          <div className="bg-[#F4F5F7] rounded-2xl border border-slate-200/80 p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-slate-700" />
                <h2 className="text-xs font-bold text-slate-900">Performance Mensuelle</h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/comptabilite/etats-financiers')}
                className="text-[11px] font-medium text-slate-500 hover:text-slate-900 inline-flex items-center gap-0.5"
              >
                <span>Bilan</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-slate-200/60 rounded-xl p-3">
                <p className="text-[10px] text-slate-500 font-medium">Chiffre d’affaires</p>
                <p className="text-sm font-bold text-slate-900 mt-1">
                  {hideAmounts ? '••••••' : `$${monthlyRevenue.toLocaleString('en-US')}`}
                </p>
              </div>
              <div className="bg-slate-200/60 rounded-xl p-3">
                <p className="text-[10px] text-slate-500 font-medium">Dépenses</p>
                <p className="text-sm font-bold text-slate-900 mt-1">
                  {hideAmounts ? '••••••' : `$${monthlyExpenses.toLocaleString('en-US')}`}
                </p>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                <span>Marge nette estimée</span>
                <span className="text-slate-900">{marginPct}%</span>
              </div>
              <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${marginPct}%`, backgroundColor: activeBranding.primaryColor }}
                />
              </div>
            </div>
          </div>

          {/* Carte 2 : Liaison Comptable Automatique ("Affiliate Program" style) */}
          <div className="bg-[#F4F5F7] rounded-2xl border border-slate-200/80 p-4 flex items-center justify-between gap-3">
            <div className="space-y-2">
              <h2 className="text-xs font-bold text-slate-900">Liaison Caisse → Comptable</h2>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Reçus 80mm et Bons de sortie transmis avec validation auto à 00h00.
              </p>
              <button
                type="button"
                onClick={() => navigate('/comptabilite/ecritures')}
                className="px-3.5 py-1.5 rounded-full bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-800 transition"
              >
                Ouvrir le Journal
              </button>
            </div>
            <div className="w-12 h-12 rounded-full bg-slate-200/90 flex items-center justify-center text-slate-700 shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
          </div>

          {/* Carte 3 : Informations ("Information" style) */}
          <div className="bg-[#F4F5F7] rounded-2xl border border-slate-200/80 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-900">Informations</h2>
              <button
                type="button"
                onClick={() => navigate('/admin/utilisateurs-acces')}
                className="text-[11px] font-medium text-slate-500 hover:text-slate-900 inline-flex items-center gap-0.5"
              >
                <span>Audit</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="bg-white rounded-xl border border-slate-200/70 p-3 space-y-1">
                <p className="text-[11px] font-semibold text-slate-800 flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Taux BCC synchronisé : 1 $ = {bccRate.toLocaleString('fr-FR')} CDF</span>
                </p>
                <p className="text-[10px] text-slate-400 text-right">Temps réel</p>
              </div>

              <div className="bg-white rounded-xl border border-slate-200/70 p-3 space-y-1">
                <p className="text-[11px] font-semibold text-slate-800 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Clôture automatique des opérations POS à 00h00</span>
                </p>
                <p className="text-[10px] text-slate-400 text-right">Actif</p>
              </div>

              <div className="bg-white rounded-xl border border-slate-200/70 p-3 space-y-1">
                <p className="text-[11px] font-semibold text-slate-800 flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>4 comptes PME actifs : Admin, Comptable, Contrôleur, Gérant</span>
                </p>
                <p className="text-[10px] text-slate-400 text-right">RBAC Strict</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

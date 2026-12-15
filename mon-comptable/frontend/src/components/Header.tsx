import React, { useState, useEffect } from 'react';
import {
  Search,
  Bell,
  Sparkles,
  ChevronDown,
  ShieldCheck,
  LogOut,
  CheckCircle2,
  BookOpen,
  Coins,
  Menu,
  X,
  Layers,
  Building2,
  ShoppingCart,
  Scale,
  Briefcase,
  Users,
  Settings,
  Globe,
  Clock,
  MapPin,
  TrendingUp,
  RefreshCw,
} from 'lucide-react';
import { useAuth, getBaseAllowedSpacesForRole } from '../context/AuthContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { WorkspaceSpaceId, UserRole } from '../types';
import {
  PresenceMember,
  clearUserPresence,
  getCompanyPresenceList,
  registerUserPresence,
  subscribeToPresence,
} from '../utils/presenceTracker';
import {
  DEFAULT_BCC_EXCHANGE_RATE,
  getStoredBccExchangeRate,
  getStoredBccRateMetadata,
  saveStoredBccExchangeRate,
  subscribeToBccRateUpdates,
  syncLiveBccExchangeRate,
  BccRateMetadata,
} from '../data/accountingMockData';

interface HeaderProps {
  onToggleSidebar?: () => void;
  isSidebarOpen?: boolean;
}

export const STRICT_WORKSPACE_DEFINITIONS: {
  id: WorkspaceSpaceId;
  label: string;
  shortLabel: string;
  badge: string;
  defaultRoute: string;
  color: string;
}[] = [
  {
    id: 'gestion-commerciale',
    label: 'Gestion commerciale & trésorerie',
    shortLabel: 'Gestion Commerciale',
    badge: 'Gérant / PME',
    defaultRoute: '/',
    color: 'text-indigo-700 bg-indigo-50 border-indigo-200',
  },
  {
    id: 'ventes-pos',
    label: 'Ventes POS & Caisse',
    shortLabel: 'Ventes POS & Caisse',
    badge: 'Gérant (POS & Caisse)',
    defaultRoute: '/pos/terminal',
    color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  },
  {
    id: 'tiers-gestion',
    label: 'Tiers et Gestion',
    shortLabel: 'Tiers & Gestion',
    badge: 'Gérant / Opérations',
    defaultRoute: '/clients',
    color: 'text-amber-800 bg-amber-50 border-amber-200',
  },
  {
    id: 'extension-financiere',
    label: 'Extension Financière',
    shortLabel: 'Extension Financière',
    badge: 'Comptable SYSCOHADA',
    defaultRoute: '/comptabilite/dashboard',
    color: 'text-blue-700 bg-blue-50 border-blue-200',
  },
  {
    id: 'controle-financier',
    label: 'Contrôle Financier',
    shortLabel: 'Contrôle Financier',
    badge: 'Contrôleur / Audit',
    defaultRoute: '/finance/controle',
    color: 'text-purple-700 bg-purple-50 border-purple-200',
  },
  {
    id: 'administration-pme',
    label: 'Administration PME',
    shortLabel: 'Admin PME',
    badge: 'White Label & RBAC',
    defaultRoute: '/admin/utilisateurs-acces',
    color: 'text-slate-800 bg-slate-100 border-slate-300',
  },
  {
    id: 'plateforme-saas',
    label: 'Multi-Entreprises SaaS',
    shortLabel: 'Multi-Entreprises',
    badge: 'Super Admin',
    defaultRoute: '/admin/entreprises',
    color: 'text-rose-700 bg-rose-50 border-rose-200',
  },
];

export const Header: React.FC<HeaderProps> = ({ onToggleSidebar, isSidebarOpen = false }) => {
  const {
    user,
    activeSpace,
    setActiveSpace,
    switchRole,
    logout,
    companies,
    activeCompany,
    switchCompany,
    activeEstablishment,
    switchEstablishment,
    activeBranding,
    allowedSpaces,
    activeUserGrants,
    getDefaultRouteForRole,
  } = useAuth();

  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showCompanyMenu, setShowCompanyMenu] = useState(false);
  const [showAiModal, setShowAiModal] = useState(false);
  const [showSpaceDropdown, setShowSpaceDropdown] = useState(false);
  const [showBccMenu, setShowBccMenu] = useState(false);
  const [showPresenceMenu, setShowPresenceMenu] = useState(false);

  const location = useLocation();
  const companyDomain = activeCompany.email?.split('@')[1] || 'monxy.cd';

  const [presenceMembers, setPresenceMembers] = useState<PresenceMember[]>(() =>
    getCompanyPresenceList(activeCompany.id, companyDomain, user, location.pathname)
  );

  // Enregistrement de la présence en temps réel (heartbeat toutes les 15s + synchro inter-onglets)
  useEffect(() => {
    const refresh = () => {
      setPresenceMembers(
        getCompanyPresenceList(activeCompany.id, companyDomain, user, location.pathname)
      );
    };

    if (user) {
      registerUserPresence(activeCompany.id, user, location.pathname);
    }
    refresh();

    const interval = window.setInterval(() => {
      if (user) registerUserPresence(activeCompany.id, user, location.pathname);
      refresh();
    }, 15000);

    const unsubPresence = subscribeToPresence(refresh);
    return () => {
      window.clearInterval(interval);
      unsubPresence();
    };
  }, [activeCompany.id, companyDomain, user, location.pathname]);

  const onlineMembers = presenceMembers.filter((m) => m.isOnline);

  // Taux de change en temps réel de la Banque Centrale du Congo (BCC) : 1 USD = 2 261 CDF
  const [bccRate, setBccRate] = useState<number>(getStoredBccExchangeRate);
  const [bccMeta, setBccMeta] = useState<BccRateMetadata>(getStoredBccRateMetadata);
  const [customBccInput, setCustomBccInput] = useState<string>(String(getStoredBccExchangeRate()));

  useEffect(() => {
    const unsubscribe = subscribeToBccRateUpdates((meta) => {
      setBccRate(meta.rate);
      setBccMeta(meta);
      setCustomBccInput(String(meta.rate));
    });
    return unsubscribe;
  }, []);

  const navigate = useNavigate();

  // Filtrer uniquement les espaces autorisés pour le rôle courant + ses accès temporaires actifs
  const visibleSpaces = STRICT_WORKSPACE_DEFINITIONS.filter((sp) =>
    allowedSpaces.includes(sp.id)
  );

  const currentSpaceMeta =
    visibleSpaces.find((s) => s.id === activeSpace) ||
    visibleSpaces[0] ||
    STRICT_WORKSPACE_DEFINITIONS[0];

  const baseRoleSpaces = user ? getBaseAllowedSpacesForRole(user.role) : [];

  const handleSpaceChange = (spaceId: WorkspaceSpaceId) => {
    if (!allowedSpaces.includes(spaceId)) {
      alert(
        "Accès refusé par le RBAC :\nVotre rôle actuel n'est pas autorisé à accéder à cet espace sans un accès temporaire accordé par l'Administrateur."
      );
      return;
    }
    setActiveSpace(spaceId);
    setShowSpaceDropdown(false);
    const meta = STRICT_WORKSPACE_DEFINITIONS.find((s) => s.id === spaceId);
    if (meta) {
      navigate(meta.defaultRoute);
    }
  };

  const handleRoleSimulation = (role: UserRole, isAccredited = true) => {
    switchRole(role, isAccredited);
    setShowUserMenu(false);
    const targetRoute = getDefaultRouteForRole(role, isAccredited);
    navigate(targetRoute);
  };

  return (
    <>
      <header className="h-16 bg-white border-b border-slate-200 px-3 sm:px-5 flex items-center justify-between sticky top-0 z-30 select-none">
        {/* Left Side: Hamburger + White Label Brand + Sélecteur Entreprise + Espaces Autorisés */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {/* Bouton Hamburger pour tablettes et mobiles */}
          <button
            type="button"
            onClick={onToggleSidebar}
            className="lg:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition focus:outline-none shrink-0"
            aria-label="Basculer le menu de navigation"
          >
            {isSidebarOpen ? <X className="w-5 h-5 text-slate-800" /> : <Menu className="w-5 h-5 text-slate-800" />}
          </button>

          {/* Logo & Brand White Label Dynamique */}
          <div
            className="flex items-center gap-2 cursor-pointer shrink-0"
            onClick={() => handleSpaceChange(visibleSpaces[0]?.id || 'ventes-pos')}
          >
            {activeBranding.logoUrl ? (
              <div className="h-9 sm:h-10 max-w-[140px] px-1.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs flex items-center justify-center overflow-hidden shrink-0">
                <img
                  src={activeBranding.logoUrl}
                  alt={activeBranding.workspaceName}
                  className="max-h-8 sm:max-h-9 max-w-[128px] w-auto h-auto object-contain"
                />
              </div>
            ) : (
              <div
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-white font-extrabold text-sm sm:text-base shadow-sm tracking-tighter shrink-0"
                style={{
                  background: `linear-gradient(135deg, ${activeBranding.primaryColor}, ${activeBranding.secondaryColor})`,
                }}
              >
                {activeBranding.logoText || 'XY'}
              </div>
            )}

            <div className="flex flex-col text-left">
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-xs sm:text-sm tracking-tight text-slate-900 truncate max-w-[130px] sm:max-w-[180px]">
                  {activeBranding.workspaceName}
                </span>
                <span className="bg-blue-50 text-blue-700 text-[9px] font-extrabold px-1.5 py-0.2 rounded uppercase border border-blue-200">
                  {activeCompany.currency}
                </span>
              </div>
              <span className="text-[10px] font-semibold text-slate-500 leading-none truncate max-w-[150px]">
                {activeBranding.useCustomBranding
                  ? `${activeCompany.city} • ${activeCompany.code}`
                  : 'Mon X.Y'}
              </span>
            </div>
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Indicateur d'accès temporaire actif */}
          {activeUserGrants.length > 0 && (
            <div
              onClick={() => handleSpaceChange(activeUserGrants[0].moduleCode)}
              className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 text-amber-900 border border-amber-300 rounded-xl text-[11px] font-extrabold cursor-pointer hover:bg-amber-100 transition"
              title={`Accès temporaire actif : ${activeUserGrants[0].moduleLabel}`}
            >
              <Clock className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
              <span>Accès Temp. ({activeUserGrants.length})</span>
            </div>
          )}

          {/* Badge Taux de Change BCC en Temps Réel (1 USD = 2 261 CDF) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowBccMenu(!showBccMenu)}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 hover:bg-blue-100/80 text-blue-900 border border-blue-200 rounded-xl text-xs font-extrabold transition"
              title="Taux officiel Banque Centrale du Congo (BCC) en temps réel — Cliquez pour synchroniser ou simuler une hausse BCC"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
              <Coins className="w-3.5 h-3.5 text-blue-600" />
              <span>
                BCC Live : 1 $ = {bccRate.toLocaleString('fr-FR')} CDF
              </span>
              {bccMeta.rate !== bccMeta.previousRate && (
                <span
                  className={`px-1.5 py-0.2 rounded text-[9px] font-black ${
                    bccMeta.rate > bccMeta.previousRate
                      ? 'bg-emerald-600 text-white'
                      : 'bg-amber-500 text-slate-950'
                  }`}
                >
                  {bccMeta.rate > bccMeta.previousRate
                    ? `+${bccMeta.rate - bccMeta.previousRate} CDF`
                    : `${bccMeta.rate - bccMeta.previousRate} CDF`}
                </span>
              )}
              <ChevronDown className="w-3 h-3 text-blue-500" />
            </button>

            {showBccMenu && (
              <div className="absolute right-0 mt-2 w-84 bg-white rounded-2xl shadow-2xl border border-slate-200 p-3.5 z-50 text-xs space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <div>
                      <p className="font-black text-slate-900 text-xs">
                        Banque Centrale du Congo (BCC)
                      </p>
                      <p className="text-[10px] text-slate-500">
                        Flux de change officiel USD / CDF en temps réel
                      </p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-100 text-emerald-800 uppercase">
                    Temps Réel
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-gradient-to-r from-blue-950 to-indigo-950 text-white space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-blue-200 font-bold uppercase">
                    <span>Taux Indicatif Officiel BCC</span>
                    <span>
                      Sync :{' '}
                      {new Date(bccMeta.lastSyncAt).toLocaleTimeString('fr-FR', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between pt-0.5">
                    <span className="text-lg font-black text-emerald-300">
                      1 USD ($) = {bccRate.toLocaleString('fr-FR')} CDF
                    </span>
                    <span className="text-[10px] text-slate-300">
                      Préc. : {bccMeta.previousRate.toLocaleString('fr-FR')} CDF
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-300 leading-relaxed pt-1">
                    Dès que la Banque Centrale du Congo ajuste son taux, toute la plateforme SaaS (Caisse POS, Écritures en CDF, États Financiers) se met à jour instantanément.
                  </p>
                </div>

                {/* Boutons de test/simulation hausse temps réel BCC */}
                <div className="space-y-1.5">
                  <span className="text-[10px] font-extrabold uppercase text-slate-400 block">
                    Tester une hausse BCC en temps réel :
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => syncLiveBccExchangeRate(bccRate + 15)}
                      className="px-2.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 font-extrabold text-[11px] flex items-center justify-center gap-1 transition"
                    >
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Hausse BCC (+15 CDF)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => syncLiveBccExchangeRate(bccRate + 50)}
                      className="px-2.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 font-extrabold text-[11px] flex items-center justify-center gap-1 transition"
                    >
                      <TrendingUp className="w-3.5 h-3.5 text-blue-600" />
                      <span>Hausse BCC (+50 CDF)</span>
                    </button>
                  </div>
                </div>

                {/* Saisie manuelle ou réinitialisation au taux BCC officiel 2 261 CDF */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      value={customBccInput}
                      onChange={(e) => setCustomBccInput(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 font-extrabold text-slate-900 text-xs"
                      placeholder="Ex: 2261"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const parsed = parseFloat(customBccInput);
                        if (!isNaN(parsed) && parsed > 0) {
                          syncLiveBccExchangeRate(parsed);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px]"
                    >
                      Appliquer
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      saveStoredBccExchangeRate(DEFAULT_BCC_EXCHANGE_RATE, 'FLUX_LIVE_BCC');
                      setShowBccMenu(false);
                    }}
                    className="w-full py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] flex items-center justify-center gap-1.5 transition"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>
                      Rétablir le Taux Officiel BCC Actuel (1 $ = {DEFAULT_BCC_EXCHANGE_RATE.toLocaleString('fr-FR')} CDF)
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Indicateur de Présence Équipe en Temps Réel */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowPresenceMenu(!showPresenceMenu)}
              className="flex items-center gap-2 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-900 border border-emerald-200 rounded-xl text-xs font-bold transition"
              title="Voir les membres actuellement connectés sur votre entreprise"
            >
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <div className="hidden sm:flex -space-x-1.5">
                {onlineMembers.slice(0, 3).map((m) => (
                  <span
                    key={m.id}
                    className="w-5 h-5 rounded-full bg-slate-800 text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white"
                  >
                    {m.initials}
                  </span>
                ))}
              </div>
              <span className="whitespace-nowrap">{onlineMembers.length} en ligne</span>
            </button>

            {showPresenceMenu && (
              <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-2xl border border-slate-200 p-3 z-50 text-xs space-y-2.5">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div>
                    <p className="font-extrabold text-slate-900">Présence en temps réel</p>
                    <p className="text-[10px] text-slate-500">
                      {activeCompany.tradeName} • {onlineMembers.length}/{presenceMembers.length} connecté(s)
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                    En direct
                  </span>
                </div>

                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {presenceMembers.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2.5 p-2 rounded-xl hover:bg-slate-50 transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative shrink-0">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold ${
                              m.isOnline
                                ? 'bg-slate-900 text-white'
                                : 'bg-slate-200 text-slate-500'
                            }`}
                          >
                            {m.initials}
                          </div>
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
                              m.isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">
                            {m.name}{' '}
                            {m.isCurrentUser && (
                              <span className="text-[10px] font-semibold text-emerald-600">(Vous)</span>
                            )}
                          </p>
                          <p className="text-[10px] text-slate-500 truncate">
                            {m.roleLabel} • {m.isOnline ? m.currentModule : m.lastSeenLabel}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                          m.isOnline
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        {m.isOnline ? 'En ligne' : 'Hors ligne'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Bouton IA Conversationnelle : Mon comptable */}
          <button
            onClick={() => navigate('/assistant-ia')}
            className="flex items-center gap-1.5 px-3 py-1.5 text-white rounded-xl text-xs font-bold shadow-2xs hover:opacity-95 transition"
            style={{ backgroundColor: activeBranding.buttonColor || activeBranding.primaryColor }}
            title="Ouvrir Mon comptable (IA Conversationnelle & Vocale — PDF, Word, Excel)"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Mon comptable</span>
          </button>

          {/* Menu Profil & Switcher de Rôles / Entreprises */}
          <div className="relative">
            <button
              onClick={() => setShowUserMenu(!showUserMenu)}
              className="flex items-center gap-2 p-1 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-200 transition"
            >
              <div
                className="w-8 h-8 rounded-lg text-white font-bold flex items-center justify-center text-xs shadow-xs"
                style={{ backgroundColor: activeBranding.primaryColor }}
              >
                {user?.name
                  ? user.name
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .substring(0, 2)
                      .toUpperCase()
                  : 'DK'}
              </div>
              <div className="hidden md:flex flex-col text-left">
                <span className="text-xs font-bold text-slate-800 leading-tight truncate max-w-[130px]">
                  {user?.name}
                </span>
                <span className="text-[10px] text-slate-500 font-bold">
                  Rôle : {user?.role}
                </span>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {showUserMenu && (
              <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-2xl border border-slate-200 p-2.5 z-50 text-xs space-y-2">
                <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                  <p className="font-extrabold text-slate-900">{user?.name}</p>
                  <p className="text-[11px] text-slate-500">{user?.email}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] px-2 py-0.5 bg-blue-100 text-blue-800 font-extrabold rounded-full">
                      Rôle : {user?.role}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 bg-slate-200 text-slate-800 font-bold rounded-full">
                      {activeCompany.tradeName}
                    </span>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-1.5">
                  <button
                    onClick={async () => {
                      setShowUserMenu(false);
                      if (user) clearUserPresence(activeCompany.id, user.id);
                      await logout();
                      navigate('/login');
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-rose-600 hover:bg-rose-50 flex items-center gap-1.5 font-bold"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Déconnexion</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Modal Assistant IA */}
      {showAiModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">
                    Assistant IA — {activeBranding.workspaceName}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Expertise SYSCOHADA, Multi-Entreprises & Profil Métier ({activeCompany.sectorLabel})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowAiModal(false)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="py-4 space-y-3 text-xs">
              <div className="bg-indigo-50/70 border border-indigo-100 rounded-xl p-3 text-indigo-950">
                <p className="font-bold mb-1">
                  🏢 Isolation Multi-Entreprises ({activeCompany.code}) :
                </p>
                <p className="text-slate-600 leading-relaxed">
                  Vous travaillez dans l’environnement cloisonné de <strong>{activeCompany.tradeName}</strong> ({activeEstablishment.name}). Chiffre d’affaires mensuel : <strong>${activeCompany.stats.monthlyRevenue.toLocaleString()} USD</strong>.
                </p>
              </div>
              <div className="bg-emerald-50/70 border border-emerald-100 rounded-xl p-3 text-emerald-950">
                <p className="font-bold mb-1">🔒 Contrôle RBAC Actif :</p>
                <p className="text-slate-600 leading-relaxed">
                  Votre rôle <strong>{user?.role}</strong> dispose de {visibleSpaces.length} espace(s) autorisé(s) et de {activeUserGrants.length} accès temporaire(s) actif(s).
                </p>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setShowAiModal(false)}
                className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 rounded-xl"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

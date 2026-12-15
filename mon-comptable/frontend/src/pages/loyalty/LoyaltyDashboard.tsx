import React, { useState, useEffect } from 'react';
import {
  Gift,
  Users,
  Send,
  Download,
  QrCode,
  Settings,
  MessageSquare,
  Printer,
  Clock,
  CheckCircle2,
  ExternalLink,
  Save,
  BellOff,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  LoyaltyCard,
  LoyaltyProgramSettings,
  LoyaltyWhatsAppLog,
  generateQrSvgDataUrl,
  getCompanyLoyaltyCards,
  getCompanyWhatsAppLogs,
  getLoyaltyProgram,
  runInactivityRemindersNow,
  saveLoyaltyProgram,
  sendManualLoyaltyReminder,
  subscribeToLoyaltyUpdates,
} from '../../utils/loyaltyStore';

export const LoyaltyDashboard: React.FC = () => {
  const { user, activeCompany, activeBranding } = useAuth();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';

  const [activeTab, setActiveTab] = useState<'CLIENTS' | 'POSTER' | 'WHATSAPP' | 'SETTINGS'>('CLIENTS');
  const [program, setProgram] = useState<LoyaltyProgramSettings>(() =>
    getLoyaltyProgram(activeCompany.id)
  );
  const [cards, setCards] = useState<LoyaltyCard[]>(() =>
    getCompanyLoyaltyCards(activeCompany.id)
  );
  const [logs, setLogs] = useState<LoyaltyWhatsAppLog[]>(() =>
    getCompanyWhatsAppLogs(activeCompany.id)
  );
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => {
      setProgram(getLoyaltyProgram(activeCompany.id));
      setCards(getCompanyLoyaltyCards(activeCompany.id));
      setLogs(getCompanyWhatsAppLogs(activeCompany.id));
    };
    refresh();
    return subscribeToLoyaltyUpdates(refresh);
  }, [activeCompany.id]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  const now = Date.now();
  const inactiveCards = cards.filter((c) => {
    const days = (now - new Date(c.lastVisitAt).getTime()) / (24 * 3600 * 1000);
    return days >= program.inactivityDays && !c.optedOut;
  });

  const totalStamps = cards.reduce((acc, c) => acc + c.totalStamps, 0);
  const totalRewards = cards.reduce((acc, c) => acc + c.rewardsEarned, 0);
  const returningClients = cards.filter((c) => c.totalVisits >= 2).length;
  const returnRate = cards.length > 0 ? Math.round((returningClients / cards.length) * 100) : 0;
  const optedOutCount = cards.filter((c) => c.optedOut).length;

  const enrollUrl = `${window.location.origin}/fidelite/${activeCompany.slug}`;
  const enrollQrImg = generateQrSvgDataUrl(enrollUrl, activeBranding.primaryColor || '#0f172a');

  const handleRunInactivitySegment = () => {
    const sent = runInactivityRemindersNow(activeCompany.id, activeCompany.tradeName);
    showNotice(
      sent > 0
        ? `✅ ${sent} relance(s) WhatsApp d'inactivité (≥ ${program.inactivityDays} jours) envoyée(s) !`
        : `Aucun client éligible à la relance automatique (délai ${program.inactivityDays} jours ou plafond 3 relances atteint).`
    );
  };

  const handleManualRemind = (card: LoyaltyCard) => {
    const log = sendManualLoyaltyReminder(activeCompany.id, activeCompany.tradeName, card.id);
    showNotice(
      log.status === 'SKIPPED_OPT_OUT'
        ? `⚠️ ${card.customerName} s'est désabonné (STOP) : aucun message envoyé.`
        : `✅ Relance WhatsApp envoyée à ${card.customerName} (${card.phoneE164}).`
    );
  };

  const handleExportCsv = () => {
    const header = 'Nom;WhatsApp;Tampons;Visites;Recompenses;OptOut;DerniereVisite';
    const rows = cards.map(
      (c) =>
        `"${c.customerName}";"${c.phoneE164}";${c.currentStamps};${c.totalVisits};${c.rewardsEarned};${c.optedOut ? 'OUI' : 'NON'};"${c.lastVisitAt}"`
    );
    const blob = new Blob(['\ufeff' + [header, ...rows].join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fidelite_${activeCompany.slug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    saveLoyaltyProgram(program);
    showNotice('✅ Paramètres du programme de fidélité enregistrés avec succès.');
  };

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Fidélité Digitale & Relances WhatsApp — {activeCompany.tradeName}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Cartes wallet clients, tamponnage POS anti-fraude et relance automatique d’inactivité ({program.inactivityDays} jours)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRunInactivitySegment}
            className="px-3.5 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 shadow-xs hover:opacity-95 transition"
            style={{ backgroundColor: activeBranding.primaryColor }}
          >
            <Send className="w-3.5 h-3.5" />
            <span>Relancer inactifs ({inactiveCards.length})</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
          {notice}
        </div>
      )}

      {/* 5 Cartes KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80">
          <p className="text-[11px] font-medium text-slate-500">Clients inscrits</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{cards.length}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80">
          <p className="text-[11px] font-medium text-slate-500">Tampons attribués</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{totalStamps}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80">
          <p className="text-[11px] font-medium text-slate-500">Récompenses</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{totalRewards}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80">
          <p className="text-[11px] font-medium text-slate-500">Taux de retour</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">{returnRate}%</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 col-span-2 lg:col-span-1">
          <p className="text-[11px] font-medium text-slate-500">Inactifs (≥ {program.inactivityDays}j) / STOP</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">
            {inactiveCards.length} <span className="text-xs font-semibold text-slate-400">/ {optedOutCount} STOP</span>
          </p>
        </div>
      </div>

      {/* Onglets */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3 text-xs">
        {[
          { id: 'CLIENTS', label: `Clients & Inactifs (${cards.length})`, icon: <Users className="w-3.5 h-3.5" /> },
          { id: 'POSTER', label: 'Affiche Boutique A5/A4 & QR', icon: <QrCode className="w-3.5 h-3.5" /> },
          { id: 'WHATSAPP', label: `Journal WhatsApp (${logs.length})`, icon: <MessageSquare className="w-3.5 h-3.5" /> },
          ...(isAdmin
            ? [{ id: 'SETTINGS', label: 'Paramétrage Programme (Admin)', icon: <Settings className="w-3.5 h-3.5" /> }]
            : []),
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id as any)}
            className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-1.5 transition ${
              activeTab === t.id
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* ONGLET 1 : CLIENTS & RELANCES */}
      {activeTab === 'CLIENTS' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[700px] text-xs">
              <thead>
                <tr className="bg-[#F4F5F7] border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-4">Client & WhatsApp</th>
                  <th className="py-3 px-4">Tampons</th>
                  <th className="py-3 px-4">Visites & Cadeaux</th>
                  <th className="py-3 px-4">Statut / Inactivité</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cards.map((c) => {
                  const daysInactive = Math.floor(
                    (now - new Date(c.lastVisitAt).getTime()) / (24 * 3600 * 1000)
                  );
                  const isInactive = daysInactive >= program.inactivityDays;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{c.customerName}</p>
                        <p className="text-[11px] font-mono text-slate-500">{c.phoneE164}</p>
                      </td>
                      <td className="py-3 px-4 font-extrabold text-slate-900">
                        {c.currentStamps} / {program.stampsRequired}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {c.totalVisits} visite(s) • <strong>{c.rewardsEarned}</strong> cadeau(x)
                      </td>
                      <td className="py-3 px-4">
                        {c.optedOut ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">
                            <BellOff className="w-3 h-3" /> STOP (Désabonné)
                          </span>
                        ) : isInactive ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            <Clock className="w-3 h-3" /> Inactif ({daysInactive}j) • Relances: {c.consecutiveRemindersSent}/{program.maxConsecutiveReminders}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700">
                            <CheckCircle2 className="w-3 h-3" /> Actif ({daysInactive}j)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <a
                          href={`/carte/${c.cardToken}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px]"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Carte</span>
                        </a>
                        <button
                          type="button"
                          disabled={c.optedOut}
                          onClick={() => handleManualRemind(c)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-bold text-[11px]"
                        >
                          <Send className="w-3 h-3" />
                          <span>Relancer maintenant</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ONGLET 2 : AFFICHE BOUTIQUE A5/A4 IMPRIMABLE */}
      {activeTab === 'POSTER' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 bg-white rounded-3xl border border-slate-200 p-6 shadow-md text-center space-y-5">
            <div
              className="rounded-2xl p-6 text-white space-y-3"
              style={{
                background: `linear-gradient(145deg, ${activeBranding.primaryColor}, ${activeBranding.secondaryColor})`,
              }}
            >
              {activeBranding.logoUrl ? (
                <div className="h-14 max-w-[160px] mx-auto px-3 rounded-xl bg-white flex items-center justify-center">
                  <img
                    src={activeBranding.logoUrl}
                    alt={activeCompany.tradeName}
                    className="max-h-11 w-auto object-contain"
                  />
                </div>
              ) : (
                <div className="w-14 h-14 mx-auto rounded-xl bg-white/20 flex items-center justify-center font-black text-xl">
                  {activeBranding.logoText}
                </div>
              )}
              <h2 className="text-xl font-extrabold">{activeCompany.tradeName}</h2>
              <p className="text-sm font-bold text-white/90">{program.rewardTitle}</p>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-bold text-slate-900">
                Scannez ce QR Code pour créer votre carte fidélité en 15 secondes !
              </p>
              <img src={enrollQrImg} alt="QR Inscription" className="w-52 h-52 mx-auto border border-slate-200 rounded-2xl p-2" />
              <p className="text-[11px] font-mono text-slate-500 break-all">{enrollUrl}</p>
            </div>

            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimer Affiche A5 / A4</span>
              </button>
              <a
                href={`/fidelite/${activeCompany.slug}`}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Tester la page client</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ONGLET 3 : JOURNAL DES MESSAGES WHATSAPP */}
      {activeTab === 'WHATSAPP' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
          {logs.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">
              Aucun message WhatsApp envoyé pour le moment. Inscrivez un client ou lancez une relance pour voir le journal en mode dev.
            </p>
          ) : (
            logs.map((l) => (
              <div
                key={l.id}
                className="p-3.5 rounded-xl bg-[#F8F9FB] border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{l.customerName}</span>
                    <span className="font-mono text-[11px] text-slate-500">{l.phoneE164}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-200 text-[10px] font-bold text-slate-700">
                      {l.messageType}
                    </span>
                  </div>
                  <p className="text-slate-600">« {l.bodyPreview} »</p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${
                    l.status === 'SENT'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {l.status} ({l.provider})
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* ONGLET 4 : PARAMÉTRAGE PROGRAMME (ADMIN UNIQUEMENT) */}
      {activeTab === 'SETTINGS' && isAdmin && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4 text-xs max-w-3xl"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900">
              Paramétrage du Programme de Fidélité ({activeCompany.tradeName})
            </h2>
            <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={program.isActive}
                onChange={(e) => setProgram({ ...program, isActive: e.target.checked })}
                className="w-4 h-4"
              />
              <span>Programme actif</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Tampons requis</label>
              <input
                type="number"
                min={2}
                max={20}
                value={program.stampsRequired}
                onChange={(e) =>
                  setProgram({ ...program, stampsRequired: Number(e.target.value) || 10 })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Nature de la récompense</label>
              <input
                type="text"
                value={program.rewardTitle}
                onChange={(e) => setProgram({ ...program, rewardTitle: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Règle d’attribution</label>
              <select
                value={program.attributionMode}
                onChange={(e) =>
                  setProgram({ ...program, attributionMode: e.target.value as any })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
              >
                <option value="PER_VISIT">1 tampon par visite</option>
                <option value="PER_AMOUNT">Proportionnel au montant (USD / CDF)</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Délai anti-doublon (minutes)
              </label>
              <input
                type="number"
                min={0}
                value={program.antiDuplicateMinutes}
                onChange={(e) =>
                  setProgram({ ...program, antiDuplicateMinutes: Number(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Relance d’inactivité après (jours)
              </label>
              <input
                type="number"
                min={1}
                value={program.inactivityDays}
                onChange={(e) =>
                  setProgram({ ...program, inactivityDays: Number(e.target.value) || 14 })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Plafond relances d’affilée
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={program.maxConsecutiveReminders}
                onChange={(e) =>
                  setProgram({ ...program, maxConsecutiveReminders: Number(e.target.value) || 3 })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
              />
            </div>
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl text-white font-bold inline-flex items-center gap-2 shadow-xs"
            style={{ backgroundColor: activeBranding.primaryColor }}
          >
            <Save className="w-4 h-4" />
            <span>Enregistrer la configuration</span>
          </button>
        </form>
      )}
    </div>
  );
};

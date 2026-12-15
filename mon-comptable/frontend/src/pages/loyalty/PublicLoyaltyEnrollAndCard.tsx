import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Gift,
  CheckCircle2,
  Smartphone,
  ShieldCheck,
  Award,
  Download,
  BellOff,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { INITIAL_TENANT_COMPANIES } from '../../data/multiTenantMockData';
import {
  enrollLoyaltyCustomer,
  generateQrSvgDataUrl,
  getLoyaltyCardByToken,
  getLoyaltyProgram,
  optOutLoyaltyCard,
} from '../../utils/loyaltyStore';

/**
 * 1. PAGE PUBLIQUE D'INSCRIPTION MOBILE-FIRST (/fidelite/:slug)
 * Sans mot de passe, création de carte en < 20 secondes, zéro donnée comptable exposée.
 */
export const PublicLoyaltyEnroll: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const company =
    INITIAL_TENANT_COMPANIES.find((c) => c.slug === slug) || INITIAL_TENANT_COMPANIES[0];
  const program = getLoyaltyProgram(company.id);

  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('+243 ');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const { card } = enrollLoyaltyCustomer({
        companyId: company.id,
        companyName: company.tradeName,
        customerName,
        rawPhone: phone,
        consentAccepted: consent,
      });
      navigate(`/carte/${card.cardToken}`);
    } catch (err: any) {
      setError(err.message || "Erreur lors de la création de votre carte.");
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F4F6] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-200/80 overflow-hidden">
        {/* En-tête aux couleurs & logo de la PME */}
        <div
          className="p-6 text-white text-center space-y-3"
          style={{
            background: `linear-gradient(145deg, ${company.branding.primaryColor}, ${company.branding.secondaryColor})`,
          }}
        >
          {company.branding.logoUrl ? (
            <div className="h-14 max-w-[160px] mx-auto px-3 rounded-2xl bg-white flex items-center justify-center shadow-md">
              <img
                src={company.branding.logoUrl}
                alt={company.tradeName}
                className="max-h-11 w-auto object-contain"
              />
            </div>
          ) : (
            <div className="w-14 h-14 mx-auto rounded-2xl bg-white/20 backdrop-blur-xs border border-white/30 flex items-center justify-center font-black text-xl">
              {company.branding.logoText || 'XY'}
            </div>
          )}

          <div>
            <p className="text-[11px] uppercase tracking-wider font-bold text-white/80">
              Carte de Fidélité Digitale
            </p>
            <h1 className="text-xl font-extrabold">{company.tradeName}</h1>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-xs font-bold">
            <Gift className="w-3.5 h-3.5" />
            <span>{program.rewardTitle}</span>
          </div>
        </div>

        {/* Formulaire ultra-rapide (< 20s) */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="text-center space-y-1">
            <h2 className="text-base font-bold text-slate-900">
              Créez votre carte en 15 secondes
            </h2>
            <p className="text-xs text-slate-500">
              Cumulez {program.stampsRequired} tampons et profitez de votre cadeau offert.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Votre nom complet *</label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Ex: Chantal Mwamba"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-300"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Numéro WhatsApp (+243 par défaut) *
              </label>
              <div className="relative">
                <Smartphone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+243 81 555 0101"
                  className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-300"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200/80 cursor-pointer">
              <input
                type="checkbox"
                required
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-300"
              />
              <span className="text-[11px] text-slate-600 leading-relaxed">
                {program.consentText}
              </span>
            </label>
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-xl text-white text-sm font-bold shadow-md hover:opacity-95 transition flex items-center justify-center gap-2"
            style={{ backgroundColor: company.branding.primaryColor }}
          >
            <Sparkles className="w-4 h-4" />
            <span>Obtenir ma carte digitale</span>
          </button>

          <p className="text-[10px] text-center text-slate-400 flex items-center justify-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>Sans mot de passe • Désabonnement WhatsApp possible via STOP</span>
          </p>
        </form>
      </div>
    </div>
  );
};

/**
 * 2. CARTE DE FIDÉLITÉ DIGITALE STYLE WALLET (/carte/:token)
 */
export const PublicLoyaltyCard: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [card, setCard] = useState(() => (token ? getLoyaltyCardByToken(token) : undefined));
  const [pwaNotice, setPwaNotice] = useState<string | null>(null);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  useEffect(() => {
    const handler = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (!card) {
    return (
      <div className="min-h-screen bg-[#F3F4F6] flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 max-w-sm w-full text-center space-y-2">
          <p className="text-sm font-bold text-slate-900">Carte introuvable</p>
          <p className="text-xs text-slate-500">
            Scannez le QR code affiché en boutique pour créer votre carte de fidélité.
          </p>
        </div>
      </div>
    );
  }

  const company =
    INITIAL_TENANT_COMPANIES.find((c) => c.id === card.companyId) || INITIAL_TENANT_COMPANIES[0];
  const program = getLoyaltyProgram(company.id);
  const qrImg = generateQrSvgDataUrl(card.qrPayload, company.branding.secondaryColor || '#0f172a');
  const rewardReady = card.currentStamps >= program.stampsRequired;

  const handleInstallPwa = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      setDeferredPrompt(null);
    } else {
      setPwaNotice(
        'Dans votre navigateur mobile, appuyez sur le menu (⋮ ou Partager) puis « Ajouter à l’écran d’accueil » pour garder votre carte comme une app.'
      );
    }
  };

  const handleOptOut = () => {
    if (window.confirm('Souhaitez-vous ne plus recevoir aucun message WhatsApp (STOP) ?')) {
      const updated = optOutLoyaltyCard(card.cardToken);
      if (updated) setCard({ ...updated });
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F4F6] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-4">
        {/* CARTE WALLET PRINCIPALE (FIDÉLIA / ORION STYLE) */}
        <div
          className="rounded-3xl p-5 text-white shadow-2xl space-y-5 relative overflow-hidden"
          style={{
            background: `linear-gradient(155deg, ${company.branding.primaryColor}, ${company.branding.secondaryColor})`,
          }}
        >
          {/* En-tête Logo PME + Compteur */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {company.branding.logoUrl ? (
                <div className="h-10 max-w-[110px] px-2 rounded-xl bg-white flex items-center justify-center shrink-0">
                  <img
                    src={company.branding.logoUrl}
                    alt={company.tradeName}
                    className="max-h-8 w-auto object-contain"
                  />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center font-black text-sm shrink-0">
                  {company.branding.logoText}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-extrabold truncate">{company.tradeName}</p>
                <p className="text-[10px] text-white/75 truncate">Carte Fidélité Digitale</p>
              </div>
            </div>

            <span className="px-2.5 py-1 rounded-full bg-white/20 text-xs font-black shrink-0">
              {card.currentStamps} / {program.stampsRequired}
            </span>
          </div>

          {/* Nom du client + Message récompense */}
          <div>
            <p className="text-[10px] uppercase tracking-wider text-white/70">Titulaire</p>
            <h1 className="text-lg font-extrabold">{card.customerName}</h1>
            <p className="text-xs text-white/85 mt-1 flex items-center gap-1.5">
              <Gift className="w-3.5 h-3.5 shrink-0" />
              <span>{program.rewardTitle}</span>
            </p>
          </div>

          {/* Grille de tampons */}
          <div className="grid grid-cols-5 gap-2 bg-black/15 p-3 rounded-2xl border border-white/15">
            {Array.from({ length: program.stampsRequired }).map((_, idx) => {
              const filled = idx < card.currentStamps;
              return (
                <div
                  key={idx}
                  className={`aspect-square rounded-full flex items-center justify-center text-xs font-black border-2 transition ${
                    filled
                      ? 'bg-white text-slate-900 border-white shadow-sm'
                      : 'bg-white/10 text-white/50 border-white/25'
                  }`}
                >
                  {filled ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : idx + 1}
                </div>
              );
            })}
          </div>

          {rewardReady && (
            <div className="p-2.5 rounded-xl bg-emerald-400 text-slate-950 text-xs font-extrabold text-center flex items-center justify-center gap-1.5 shadow-sm">
              <Award className="w-4 h-4" />
              <span>Récompense disponible ! Présentez ce QR en caisse.</span>
            </div>
          )}

          {/* QR Code Personnel Signé */}
          <div className="bg-white rounded-2xl p-4 text-center space-y-2 text-slate-800">
            <img src={qrImg} alt="QR Fidélité" className="w-40 h-40 mx-auto" />
            <p className="text-[11px] font-bold text-slate-700">
              Présentez ce QR code au Gérant en caisse
            </p>
            <p className="text-[10px] font-mono text-slate-400 truncate">{card.qrPayload}</p>
          </div>

          {/* Statistiques client */}
          <div className="grid grid-cols-2 gap-2 text-center text-xs">
            <div className="bg-white/10 rounded-xl p-2">
              <span className="block text-[10px] text-white/75">Visites totales</span>
              <strong className="text-sm">{card.totalVisits}</strong>
            </div>
            <div className="bg-white/10 rounded-xl p-2">
              <span className="block text-[10px] text-white/75">Récompenses gagnées</span>
              <strong className="text-sm">{card.rewardsEarned}</strong>
            </div>
          </div>
        </div>

        {/* Boutons Wallet / PWA + Opt-out */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleInstallPwa}
            className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Écran d’accueil</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setPwaNotice(
                'Google Wallet : configurez GOOGLE_WALLET_ISSUER_ID dans .env pour activer le pass natif Google Wallet.'
              )
            }
            className="py-2.5 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 shadow-2xs transition"
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>Google Wallet</span>
          </button>
        </div>

        {pwaNotice && (
          <div className="p-3 rounded-xl bg-white border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
            {pwaNotice}
          </div>
        )}

        <div className="text-center">
          {card.optedOut ? (
            <span className="text-[11px] text-slate-400">
              Désabonné des messages WhatsApp (STOP actif)
            </span>
          ) : (
            <button
              type="button"
              onClick={handleOptOut}
              className="text-[11px] text-slate-400 hover:text-rose-600 inline-flex items-center gap-1 transition"
            >
              <BellOff className="w-3 h-3" />
              <span>Ne plus recevoir de messages WhatsApp (STOP)</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  Check,
  Sparkles,
} from 'lucide-react';
import { useAuth, resolveCompanyAndRoleFromEmail } from '../context/AuthContext';

const loginSchema = z.object({
  email: z
    .string()
    .min(1, "L'adresse e-mail est obligatoire")
    .email('Veuillez entrer une adresse e-mail valide'),
  password: z
    .string()
    .min(1, 'Le mot de passe est obligatoire')
    .min(6, 'Le mot de passe doit comporter au moins 6 caractères'),
  rememberMe: z.boolean(),
});

type LoginFormData = z.infer<typeof loginSchema>;

export const Login: React.FC = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const { loginWithCredentials, companies } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: 'admin@monxy.cd',
      password: 'Admin123!',
      rememberMe: true,
    },
  });

  const watchedEmail = watch('email') || '';
  const watchedPassword = watch('password') || '';
  const hasMinLength = watchedPassword.length >= 8;
  const hasNumberOrSymbol = /[0-9!@#$%^&*(),.?":{}|<>]/.test(watchedPassword);
  const detectedInfo = resolveCompanyAndRoleFromEmail(watchedEmail, companies);

  const onSubmit = async (data: LoginFormData) => {
    setServerError(null);
    const result = await loginWithCredentials(data.email, data.password, data.rememberMe);
    if (result.success) {
      navigate(result.redirectUrl || '/');
    } else {
      setServerError(result.error || 'Identifiants invalides. Veuillez réessayer.');
    }
  };

  const fillDemoAccount = (email: string, pass: string) => {
    setValue('email', email, { shouldValidate: true });
    setValue('password', pass, { shouldValidate: true });
    setServerError(null);
  };

  return (
    <div className="min-h-screen bg-[#F3F4F6] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-5xl bg-white rounded-3xl shadow-xl border border-slate-200/80 overflow-hidden grid grid-cols-1 md:grid-cols-2 min-h-[640px]">
        {/* ================================================================= */}
        {/* COLONNE GAUCHE : FOND BLEU NUIT DÉGRADÉ + BULLES FLOTTANTES       */}
        {/* ================================================================= */}
        <div
          className="relative p-7 sm:p-9 text-white flex flex-col justify-between overflow-hidden min-h-[320px] md:min-h-full"
          style={{
            background:
              'linear-gradient(155deg, #030A1C 0%, #071940 42%, #0F3482 78%, #1A52B8 100%)',
          }}
        >
          {/* Grille géométrique subtile en arrière-plan */}
          <div
            className="absolute inset-0 opacity-[0.07] pointer-events-none"
            style={{
              backgroundImage:
                'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
              backgroundSize: '36px 36px',
            }}
          />

          {/* En-tête Logo */}
          <div className="relative z-10 flex items-center gap-2.5">
            <img
              src="/logo-monxy.jpg"
              alt="Mon X.Y"
              className="w-9 h-9 rounded-xl object-cover border border-white/25 shadow-sm"
            />
            <span className="font-bold text-base tracking-tight text-white">
              Mon X.Y
            </span>
          </div>

          {/* Zone centrale : Pilules flottantes + Titre + Avatars */}
          <div className="relative z-10 my-8 space-y-6">
            {/* Pilules flottantes supérieures */}
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium">
              <span className="px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-blue-100 shadow-sm">
                Taux BCC Temps Réel
              </span>
              <span className="px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-blue-100 shadow-sm -mt-6 hidden sm:inline-block">
                Ventes POS & Caisse
              </span>
            </div>

            {/* Étoile + Titre Hero */}
            <div className="space-y-3 pt-2">
              <Sparkles className="w-6 h-6 text-white fill-white" />
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.15] text-white">
                Pilotez votre PME
                <br />
                en toute liberté
              </h1>
            </div>

            {/* Avatars superposés + texte */}
            <div className="flex items-center gap-3 pt-1">
              <div className="flex -space-x-2">
                {[
                  { init: 'DK', bg: '#2563EB' },
                  { init: 'MK', bg: '#0EA5E9' },
                  { init: 'JM', bg: '#6366F1' },
                  { init: 'FI', bg: '#10B981' },
                ].map((av) => (
                  <span
                    key={av.init}
                    className="w-8 h-8 rounded-full border-2 border-[#0B2255] text-[10px] font-bold text-white flex items-center justify-center shadow-xs"
                    style={{ backgroundColor: av.bg }}
                  >
                    {av.init}
                  </span>
                ))}
              </div>
              <p className="text-xs text-blue-100/90 leading-snug">
                4 comptes connectés pour chaque PME
              </p>
            </div>

            {/* Pilules flottantes inférieures */}
            <div className="flex items-center justify-between gap-2 pt-4 text-[11px] font-medium">
              <span className="px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-blue-100 shadow-sm">
                SYSCOHADA & Bilan FC
              </span>
              <span className="px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-blue-100 shadow-sm hidden sm:inline-block">
                Assistant IA Vocal
              </span>
            </div>
          </div>

          {/* Pied de page gauche */}
          <div className="relative z-10 flex items-center justify-between text-[11px] text-blue-200/70">
            <span>© 2026 Mon X.Y. Tous droits réservés.</span>
            <span>Conditions d’utilisation</span>
          </div>
        </div>

        {/* ================================================================= */}
        {/* COLONNE DROITE : FORMULAIRE BLANC ÉPURÉ (STYLE SOCIANET)          */}
        {/* ================================================================= */}
        <div className="p-7 sm:p-10 lg:p-12 flex flex-col justify-center bg-white">
          <div className="max-w-sm w-full mx-auto space-y-5">
            {/* Titre & Sous-titre */}
            <div className="space-y-1.5">
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                Bienvenue ! 👋
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Connectez-vous à votre espace <strong>Mon X.Y</strong> pour gérer votre caisse, vos finances et vos rapports IA.
              </p>
            </div>

            {serverError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2 text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{serverError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              {/* Email professionnel (détection automatique Entreprise + Rôle via le domaine) */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email professionnel<span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="ex: gerant@salonelegance.cd"
                  {...register('email')}
                  className={`w-full bg-white border rounded-lg px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition ${
                    errors.email
                      ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500'
                      : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-600'
                  }`}
                />
                {errors.email && (
                  <p className="text-[11px] text-rose-600 mt-1">{errors.email.message}</p>
                )}

                {/* Détection automatique du domaine PME & du rôle */}
                {detectedInfo.company && detectedInfo.role && (
                  <div className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200/80 text-[11px] font-medium text-emerald-800">
                    <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                    <span>
                      <strong>{detectedInfo.company.tradeName}</strong> • {detectedInfo.roleLabel}
                    </span>
                  </div>
                )}
              </div>

              {/* Mot de passe */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Mot de passe<span className="text-rose-500">*</span>
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-[11px] font-medium text-blue-600 hover:underline"
                  >
                    Oublié ?
                  </Link>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Entrez votre mot de passe"
                    {...register('password')}
                    className={`w-full bg-white border rounded-lg pl-3.5 pr-10 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition ${
                      errors.password
                        ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500'
                        : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-600'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Indicateurs de sécurité comme sur la maquette */}
                <div className="mt-2 space-y-1 text-[11px] text-slate-400">
                  <p className="flex items-center gap-1.5">
                    <span
                      className={`w-3.5 h-3.5 rounded-full flex items-center justify-center border ${
                        hasMinLength
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-600'
                          : 'border-slate-300 text-transparent'
                      }`}
                    >
                      <Check className="w-2.5 h-2.5" />
                    </span>
                    <span className={hasMinLength ? 'text-slate-600' : ''}>
                      8 caractères minimum
                    </span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <span
                      className={`w-3.5 h-3.5 rounded-full flex items-center justify-center border ${
                        hasNumberOrSymbol
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-600'
                          : 'border-slate-300 text-transparent'
                      }`}
                    >
                      <Check className="w-2.5 h-2.5" />
                    </span>
                    <span className={hasNumberOrSymbol ? 'text-slate-600' : ''}>
                      Au moins 1 chiffre ou symbole
                    </span>
                  </p>
                </div>
              </div>

              {/* Bouton Se connecter */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white font-semibold text-xs sm:text-sm py-2.5 px-4 rounded-lg shadow-xs transition flex items-center justify-center gap-2 mt-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Connexion...</span>
                  </>
                ) : (
                  <span>Se connecter</span>
                )}
              </button>
            </form>

            {/* Exemples de connexion par nom de domaine */}
            <div className="pt-2 space-y-2">
              <p className="text-[11px] text-center text-slate-400">
                Exemples par domaine (rôle@entreprise.cd)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => fillDemoAccount('admin@monxy.cd', 'Admin123!')}
                  className="py-2 px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-left transition"
                >
                  <span className="block text-[11px] font-semibold text-slate-800">🛡️ Admin PME</span>
                  <span className="block text-[10px] text-slate-400 truncate">admin@monxy.cd</span>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemoAccount('compta@salonelegance.cd', 'Compta123!')}
                  className="py-2 px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-left transition"
                >
                  <span className="block text-[11px] font-semibold text-slate-800">📖 Comptable</span>
                  <span className="block text-[10px] text-slate-400 truncate">compta@salonelegance.cd</span>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemoAccount('controleur@legourmet-kin.cd', 'Controleur123!')}
                  className="py-2 px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-left transition"
                >
                  <span className="block text-[11px] font-semibold text-slate-800">⚖️ Contrôleur</span>
                  <span className="block text-[10px] text-slate-400 truncate">controleur@legourmet-kin.cd</span>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemoAccount('gerant@maisonkasai.cd', 'Gerant123!')}
                  className="py-2 px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-left transition"
                >
                  <span className="block text-[11px] font-semibold text-slate-800">👔 Gérant POS</span>
                  <span className="block text-[10px] text-slate-400 truncate">gerant@maisonkasai.cd</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  Plus,
  Mic,
  Trash2,
  Send,
  FileText,
  FileSpreadsheet,
  Download,
  Volume2,
  MoreHorizontal,
  Tag,
  Sparkles,
  Copy,
  RefreshCw,
  X,
  Paperclip,
  Hash,
  Inbox,
  Clock,
  Archive,
  Maximize2,
  Minimize2,
  ArrowLeft,
  ChevronDown,
  Bot,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getStoredBccExchangeRate,
  getStoredEntries,
  subscribeToBccRateUpdates,
} from '../data/accountingMockData';
import {
  AiGeneratedDocument,
  exportDocumentAsExcel,
  exportDocumentAsPdf,
  exportDocumentAsWord,
} from '../utils/aiDocumentExport';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  audioUrl?: string;
  audioDurationLabel?: string;
  document?: AiGeneratedDocument;
}

interface ConversationSession {
  id: string;
  title: string;
  subtitle: string;
  avatarLetter: string;
  avatarBg: string;
  updatedAt: string;
  category: 'ALL' | 'REPORTS' | 'INVOICES';
  messages: ChatMessage[];
}

const SUGGESTIONS = [
  'Fais-moi un rapport détaillé de la comptabilité de l’entreprise en PDF, Word et Excel.',
  'Donne-moi un rapport concis de la situation financière actuelle.',
  'Génère une facture normalisée DGI RDC pour ETS Congo Tech de 2 400 USD en PDF, Word et Excel.',
  'Prépare le Journal Général et la Balance comptable SYSCOHADA en CDF pour export Excel et PDF.',
  'Établis le Bilan et le Compte de Résultat SYSCOHADA de l’exercice en cours.',
];

export const AiAssistant: React.FC = () => {
  const { user, activeCompany, activeEstablishment } = useAuth();
  const [bccRate, setBccRate] = useState<number>(getStoredBccExchangeRate);

  const [sessions, setSessions] = useState<ConversationSession[]>([
    {
      id: 'conv-1',
      title: user?.name || 'Dieudonné Kasongo',
      subtitle: 'Rapport comptable détaillé & exports PDF/Word/Excel',
      avatarLetter: (user?.name || 'DK').charAt(0).toUpperCase(),
      avatarBg: '#7C3AED',
      updatedAt: 'Maintenant',
      category: 'REPORTS',
      messages: [
        {
          id: 'm-1',
          role: 'user',
          timestamp: '09:39',
          content: `Bonjour, peux-tu préparer le suivi comptable de ${activeCompany.tradeName} et me permettre d’exporter les documents en PDF, Word et Excel ?`,
        },
        {
          id: 'm-2',
          role: 'assistant',
          timestamp: '09:39',
          content: `Bien sûr ! Je suis connecté en temps réel aux données de ${activeCompany.tradeName} (Taux BCC : 1 $ = ${getStoredBccExchangeRate().toLocaleString('fr-FR')} CDF). Demandez-moi par texte ou par audio une facture, le journal, la balance, le bilan ou un rapport détaillé / concis.`,
        },
      ],
    },
    {
      id: 'conv-2',
      title: 'Facturation Clients',
      subtitle: 'Factures normalisées DGI RDC en USD & CDF',
      avatarLetter: 'F',
      avatarBg: '#EC4899',
      updatedAt: '30s',
      category: 'INVOICES',
      messages: [
        {
          id: 'm-21',
          role: 'assistant',
          timestamp: '09:30',
          content: `Espace dédié à la génération rapide de vos factures normalisées DGI RDC en PDF, Word (.doc) et Excel (.xls).`,
        },
      ],
    },
    {
      id: 'conv-3',
      title: 'Clôture & Bilan',
      subtitle: 'Journal Général, Balance & États Financiers',
      avatarLetter: 'B',
      avatarBg: '#9333EA',
      updatedAt: '45s',
      category: 'REPORTS',
      messages: [
        {
          id: 'm-31',
          role: 'assistant',
          timestamp: '09:15',
          content: `Je peux compiler votre Journal Général, votre Balance Générale et votre Bilan SYSCOHADA en Franc Congolais (CDF).`,
        },
      ],
    },
  ]);

  const [activeSessionId, setActiveSessionId] = useState<string>('conv-1');
  const [inboxFilter, setInboxFilter] = useState<'ALL' | 'REPORTS' | 'INVOICES'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [inputText, setInputText] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mobileShowList, setMobileShowList] = useState(false);
  const [suggestionIdx, setSuggestionIdx] = useState(0);
  const [showSuggestionBox, setShowSuggestionBox] = useState(true);

  // Audio recording + speech-to-text
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const speechRecRef = useRef<any>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeToBccRateUpdates((meta) => setBccRate(meta.rate));
    return unsubscribe;
  }, []);

  const activeSession = sessions.find((s) => s.id === activeSessionId) || sessions[0];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeSession.messages.length, isThinking]);

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // Moteur IA + génération de documents PDF / Word / Excel
  const buildAiResponse = (prompt: string): { content: string; document?: AiGeneratedDocument } => {
    const lower = prompt.toLowerCase();
    const entries = getStoredEntries();
    const nowStr = new Date().toLocaleString('fr-FR');
    const docId = `${Date.now().toString().slice(-5)}`;
    const revenueUsd = activeCompany.stats.monthlyRevenue || 39740;
    const expensesUsd = activeCompany.stats.monthlyExpenses || 14600;
    const netUsd = Math.max(0, revenueUsd - expensesUsd);
    const cashUsd = activeCompany.stats.cashBalance || 25140;
    const marginPct = revenueUsd > 0 ? ((netUsd / revenueUsd) * 100).toFixed(1) : '0.0';

    if (lower.includes('facture') || lower.includes('invoice') || lower.includes('devis')) {
      const doc: AiGeneratedDocument = {
        id: `FAC-${docId}`,
        type: 'FACTURE',
        title: `Facture Normalisée N° FAC-2026-${docId}`,
        subtitle: `${activeEstablishment.name} • Norme DGI RDC`,
        companyName: activeCompany.tradeName,
        companyTaxId: activeCompany.taxId,
        companyAddress: `${activeCompany.address}, ${activeCompany.city}`,
        generatedAt: nowStr,
        bccRate,
        summaryPoints: [
          `Client : ETS Congo Tech Distribution (Kinshasa Gombe)`,
          `Devise : Dollar Américain ($ USD) + Contre-valeur légale en Franc Congolais (CDF)`,
          `Net à payer : $2,784.00 USD TTC (${Math.round(2784 * bccRate).toLocaleString('fr-FR')} CDF)`,
        ],
        tableHeaders: ['Désignation', 'Qté', 'P.U (USD)', 'Total HT (USD)', 'Contre-valeur (CDF)'],
        tableRows: [
          ['Terminal Tactile TaixunPOS 15.6" Core i5', '3', '$680.00', '$2,040.00', `${Math.round(2040 * bccRate).toLocaleString('fr-FR')} CDF`],
          ['Forfait Installation, Paramétrage & Formation', '3', '$120.00', '$360.00', `${Math.round(360 * bccRate).toLocaleString('fr-FR')} CDF`],
          ['Sous-Total HT', '', '', '$2,400.00', `${Math.round(2400 * bccRate).toLocaleString('fr-FR')} CDF`],
          ['TVA DGI RDC (16%)', '', '', '$384.00', `${Math.round(384 * bccRate).toLocaleString('fr-FR')} CDF`],
          ['TOTAL NET À PAYER TTC', '', '', '$2,784.00', `${Math.round(2784 * bccRate).toLocaleString('fr-FR')} CDF`],
        ],
        footerNote: `Règlement accepté par Cash USD, M-Pesa, Orange Money, Airtel Money ou Virement.`,
      };
      return {
        content: `J’ai généré la Facture Normalisée N° FAC-2026-${docId} pour ${activeCompany.tradeName} (TVA 16% incluse, taux BCC ${bccRate.toLocaleString('fr-FR')} CDF/$). Téléchargez-la en PDF, Word ou Excel ci-dessous.`,
        document: doc,
      };
    }

    if (lower.includes('concis') || lower.includes('résumé') || lower.includes('resume') || lower.includes('synthèse')) {
      const doc: AiGeneratedDocument = {
        id: `RPT-C-${docId}`,
        type: 'RAPPORT_CONCIS',
        title: `Rapport Comptable Concis — ${activeCompany.tradeName}`,
        subtitle: `Synthèse Exécutive Direction • Exercice 2026`,
        companyName: activeCompany.tradeName,
        companyTaxId: activeCompany.taxId,
        companyAddress: `${activeCompany.address}, ${activeCompany.city}`,
        generatedAt: nowStr,
        bccRate,
        summaryPoints: [
          `Chiffre d’affaires : $${revenueUsd.toLocaleString('en-US')} USD (${Math.round(revenueUsd * bccRate).toLocaleString('fr-FR')} CDF)`,
          `Charges & dépenses : $${expensesUsd.toLocaleString('en-US')} USD`,
          `Résultat net estimé : $${netUsd.toLocaleString('en-US')} USD — Marge ${marginPct}%`,
          `Trésorerie disponible : $${cashUsd.toLocaleString('en-US')} USD`,
        ],
        tableHeaders: ['Indicateur Clé', 'Montant (USD)', 'Contre-valeur (CDF)', 'Appréciation'],
        tableRows: [
          ['Chiffre d’Affaires', `$${revenueUsd.toLocaleString('en-US')}`, `${Math.round(revenueUsd * bccRate).toLocaleString('fr-FR')} CDF`, 'En hausse (+12%)'],
          ['Dépenses & Charges', `$${expensesUsd.toLocaleString('en-US')}`, `${Math.round(expensesUsd * bccRate).toLocaleString('fr-FR')} CDF`, 'Maîtrisées'],
          ['Résultat Net', `$${netUsd.toLocaleString('en-US')}`, `${Math.round(netUsd * bccRate).toLocaleString('fr-FR')} CDF`, `Marge ${marginPct}%`],
          ['Trésorerie Disponible', `$${cashUsd.toLocaleString('en-US')}`, `${Math.round(cashUsd * bccRate).toLocaleString('fr-FR')} CDF`, 'Saine'],
        ],
        footerNote: `Rapport exécutif concis prêt pour la Direction Générale.`,
      };
      return {
        content: `Voici le rapport concis de ${activeCompany.tradeName} : CA $${revenueUsd.toLocaleString('en-US')}, Charges $${expensesUsd.toLocaleString('en-US')}, Résultat Net $${netUsd.toLocaleString('en-US')} (Marge ${marginPct}%).`,
        document: doc,
      };
    }

    if (lower.includes('journal') || lower.includes('balance') || lower.includes('grand livre') || lower.includes('écriture')) {
      const sampleRows = entries.slice(0, 8).map((e) => [
        e.entryNumber,
        e.date.substring(0, 10),
        e.journalCode,
        e.label,
        `${e.totalDebit.toLocaleString('fr-FR')} CDF`,
        `${e.totalCredit.toLocaleString('fr-FR')} CDF`,
        e.status === 'VALIDATED' ? 'Validé' : 'En attente (00h00)',
      ]);
      const doc: AiGeneratedDocument = {
        id: `JRN-${docId}`,
        type: lower.includes('balance') ? 'BALANCE' : 'JOURNAL',
        title: lower.includes('balance')
          ? `Balance Générale SYSCOHADA — ${activeCompany.tradeName}`
          : `Journal Général Comptable (CDF) — ${activeCompany.tradeName}`,
        subtitle: `Tenue légale en Franc Congolais (CDF) • 1 $ = ${bccRate.toLocaleString('fr-FR')} CDF`,
        companyName: activeCompany.tradeName,
        companyTaxId: activeCompany.taxId,
        companyAddress: `${activeCompany.address}, ${activeCompany.city}`,
        generatedAt: nowStr,
        bccRate,
        summaryPoints: [
          `${entries.length} écritures équilibrées en base (Débit = Crédit)`,
          `Liaison Caisse POS → Comptabilité avec validation auto à 00h00`,
        ],
        tableHeaders: ['N° Écriture', 'Date', 'Journal', 'Libellé', 'Débit (CDF)', 'Crédit (CDF)', 'Statut'],
        tableRows:
          sampleRows.length > 0
            ? sampleRows
            : [['ECR-2026-001', '2026-11-30', 'VT', 'Ventes comptoir du jour', '2 261 000 CDF', '2 261 000 CDF', 'Validé']],
        footerNote: `Extrait officiel certifié équilibré en partie double (SYSCOHADA).`,
      };
      return {
        content: `J’ai compilé les ${entries.length} écritures comptables en Franc Congolais (CDF). Vous pouvez exporter le document en PDF, Word ou Excel.`,
        document: doc,
      };
    }

    if (lower.includes('bilan') || lower.includes('résultat') || lower.includes('resultat')) {
      const doc: AiGeneratedDocument = {
        id: `BIL-${docId}`,
        type: 'BILAN',
        title: `Bilan & Compte de Résultat SYSCOHADA — ${activeCompany.tradeName}`,
        subtitle: `États Financiers de Synthèse • Exercice 2026`,
        companyName: activeCompany.tradeName,
        companyTaxId: activeCompany.taxId,
        companyAddress: `${activeCompany.address}, ${activeCompany.city}`,
        generatedAt: nowStr,
        bccRate,
        summaryPoints: [
          `Produits (Classe 7) : ${Math.round(revenueUsd * bccRate).toLocaleString('fr-FR')} CDF`,
          `Charges (Classe 6) : ${Math.round(expensesUsd * bccRate).toLocaleString('fr-FR')} CDF`,
          `Résultat Net : ${Math.round(netUsd * bccRate).toLocaleString('fr-FR')} CDF (Marge ${marginPct}%)`,
        ],
        tableHeaders: ['Poste SYSCOHADA', 'Classe', 'Montant (USD)', 'Montant Légal (CDF)'],
        tableRows: [
          ['Ventes & Prestations', 'Classe 7', `$${revenueUsd.toLocaleString('en-US')}`, `${Math.round(revenueUsd * bccRate).toLocaleString('fr-FR')} CDF`],
          ['Achats & Charges Externes', 'Classe 6', `$${expensesUsd.toLocaleString('en-US')}`, `${Math.round(expensesUsd * bccRate).toLocaleString('fr-FR')} CDF`],
          ['Trésorerie Actif', 'Classe 5', `$${cashUsd.toLocaleString('en-US')}`, `${Math.round(cashUsd * bccRate).toLocaleString('fr-FR')} CDF`],
          ['RÉSULTAT NET', 'Compte 131', `$${netUsd.toLocaleString('en-US')}`, `${Math.round(netUsd * bccRate).toLocaleString('fr-FR')} CDF`],
        ],
        footerNote: `États financiers générés conformément au Plan Comptable SYSCOHADA Révisé.`,
      };
      return {
        content: `Votre Bilan & Compte de Résultat SYSCOHADA est prêt (Résultat net : $${netUsd.toLocaleString('en-US')} / ${Math.round(netUsd * bccRate).toLocaleString('fr-FR')} CDF).`,
        document: doc,
      };
    }

    const doc: AiGeneratedDocument = {
      id: `RPT-D-${docId}`,
      type: 'RAPPORT_DETAILLE',
      title: `Rapport Comptable Détaillé — ${activeCompany.tradeName}`,
      subtitle: `Analyse Complète : Trésorerie, Ventes POS, Charges & SYSCOHADA`,
      companyName: activeCompany.tradeName,
      companyTaxId: activeCompany.taxId,
      companyAddress: `${activeCompany.address}, ${activeCompany.city}`,
      generatedAt: nowStr,
      bccRate,
      summaryPoints: [
        `Établissement : ${activeEstablishment.name} (${activeCompany.sectorLabel})`,
        `Chiffre d’affaires : $${revenueUsd.toLocaleString('en-US')} (${Math.round(revenueUsd * bccRate).toLocaleString('fr-FR')} CDF)`,
        `Dépenses & sorties : $${expensesUsd.toLocaleString('en-US')} (${Math.round(expensesUsd * bccRate).toLocaleString('fr-FR')} CDF)`,
        `Résultat net : $${netUsd.toLocaleString('en-US')} (Marge ${marginPct}%) • ${entries.length} écritures`,
      ],
      tableHeaders: ['Section', 'Indicateur', 'Valeur USD', 'Contre-valeur CDF', 'Statut'],
      tableRows: [
        ['Revenus', 'Ventes POS & Factures', `$${revenueUsd.toLocaleString('en-US')}`, `${Math.round(revenueUsd * bccRate).toLocaleString('fr-FR')} CDF`, 'Conforme'],
        ['Charges', 'Dépenses & Sorties Caisse', `$${expensesUsd.toLocaleString('en-US')}`, `${Math.round(expensesUsd * bccRate).toLocaleString('fr-FR')} CDF`, 'Justifié'],
        ['Rentabilité', `Résultat Net (${marginPct}%)`, `$${netUsd.toLocaleString('en-US')}`, `${Math.round(netUsd * bccRate).toLocaleString('fr-FR')} CDF`, 'Positif'],
        ['Liquidités', 'Trésorerie Disponible', `$${cashUsd.toLocaleString('en-US')}`, `${Math.round(cashUsd * bccRate).toLocaleString('fr-FR')} CDF`, 'Disponible'],
      ],
      footerNote: `Rapport comptable détaillé généré par l'Assistant IA.`,
    };
    return {
      content: `J’ai préparé le Rapport Comptable Détaillé de ${activeCompany.tradeName} (Revenus $${revenueUsd.toLocaleString('en-US')}, Résultat Net $${netUsd.toLocaleString('en-US')}, Marge ${marginPct}%). Téléchargez-le en PDF, Word ou Excel ci-dessous.`,
      document: doc,
    };
  };

  const appendMessageAndRespond = (
    text: string,
    audioUrl?: string,
    audioDurationLabel?: string
  ) => {
    const trimmed = text.trim();
    if (!trimmed && !audioUrl) return;

    const timeStr = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed || 'Message vocal',
      timestamp: timeStr,
      audioUrl,
      audioDurationLabel,
    };

    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? {
              ...s,
              subtitle: trimmed || '🎙️ Message vocal',
              updatedAt: 'Maintenant',
              messages: [...s.messages, userMsg],
            }
          : s
      )
    );
    setInputText('');
    setIsThinking(true);

    setTimeout(() => {
      const aiResult = buildAiResponse(trimmed || 'rapport comptable détaillé');
      const aiTime = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      const aiMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: aiResult.content,
        timestamp: aiTime,
        document: aiResult.document,
      };

      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSession.id
            ? {
                ...s,
                updatedAt: 'Maintenant',
                subtitle: aiResult.document ? aiResult.document.title : aiResult.content.slice(0, 40),
                messages: [...s.messages, aiMsg],
              }
            : s
        )
      );
      setIsThinking(false);
    }, 500);
  };

  const handleSendText = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inputText.trim() || isThinking) return;
    appendMessageAndRespond(inputText);
  };

  const startAudioRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];
      setLiveTranscript('');
      setRecordingSeconds(0);
      setIsRecording(true);

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };
      mediaRecorder.start();

      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);

      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.lang = 'fr-FR';
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.onresult = (event: any) => {
          let transcript = '';
          for (let i = 0; i < event.results.length; i++) {
            transcript += event.results[i][0].transcript;
          }
          setLiveTranscript(transcript);
        };
        recognition.start();
        speechRecRef.current = recognition;
      }
    } catch {
      alert(
        "Impossible d'accéder au microphone. Veuillez autoriser le micro dans votre navigateur pour envoyer un audio."
      );
    }
  };

  const stopAndSendAudio = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;

    const finalDuration = formatTimer(recordingSeconds);
    const capturedText = liveTranscript.trim();

    if (timerRef.current) clearInterval(timerRef.current);
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
    }

    recorder.onstop = () => {
      const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
      const audioUrl = URL.createObjectURL(audioBlob);
      recorder.stream.getTracks().forEach((t) => t.stop());
      setIsRecording(false);
      setRecordingSeconds(0);
      setLiveTranscript('');
      appendMessageAndRespond(
        capturedText || 'Message vocal : Génère un rapport comptable détaillé en PDF, Word et Excel.',
        audioUrl,
        finalDuration
      );
    };
    recorder.stop();
  };

  const cancelAudioRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (timerRef.current) clearInterval(timerRef.current);
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (recorder && recorder.state !== 'inactive') {
      recorder.stream.getTracks().forEach((t) => t.stop());
      recorder.stop();
    }
    setIsRecording(false);
    setRecordingSeconds(0);
    setLiveTranscript('');
  };

  const handleNewChat = () => {
    const newId = `conv-${Date.now()}`;
    const newSession: ConversationSession = {
      id: newId,
      title: `Discussion #${sessions.length + 1}`,
      subtitle: 'Nouvelle conversation IA',
      avatarLetter: 'N',
      avatarBg: '#4F46E5',
      updatedAt: 'Maintenant',
      category: 'ALL',
      messages: [
        {
          id: `w-${Date.now()}`,
          role: 'assistant',
          timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
          content: `Nouvelle conversation ouverte pour ${activeCompany.tradeName}. Demandez un document comptable (PDF, Word, Excel) ou un rapport détaillé / concis.`,
        },
      ],
    };
    setSessions((prev) => [newSession, ...prev]);
    setActiveSessionId(newId);
    setMobileShowList(false);
  };

  const filteredSessions = sessions.filter((s) => {
    const matchesCat = inboxFilter === 'ALL' || s.category === inboxFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q || s.title.toLowerCase().includes(q) || s.subtitle.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const currentSuggestion = SUGGESTIONS[suggestionIdx % SUGGESTIONS.length];

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-[#F7F8FA] flex flex-col overflow-hidden'
          : 'rounded-2xl border border-slate-200/90 bg-[#F7F8FA] shadow-sm flex flex-col overflow-hidden h-[calc(100vh-7.5rem)] min-h-[600px]'
      }
    >
      {/* ================================================================= */}
      {/* BARRE SUPÉRIEURE GLOBALE (STYLE IMAGE : LOGO + RECHERCHE + PROFIL)*/}
      {/* ================================================================= */}
      <div className="h-12 px-4 bg-[#F7F8FA] border-b border-slate-200/80 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900">
          <span>text</span>
          <span className="text-slate-300 font-normal">|</span>
          <span className="text-xs font-semibold text-slate-500 hidden sm:inline">
            Mon comptable • {activeCompany.tradeName}
          </span>
        </div>

        {/* Recherche centrale */}
        <div className="flex-1 max-w-md flex items-center gap-2 bg-slate-200/70 rounded-lg px-3 py-1.5">
          <Search className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher ou demander à l’IA..."
            className="bg-transparent text-xs text-slate-800 placeholder:text-slate-500 focus:outline-none w-full"
          />
          <span className="hidden sm:inline text-[10px] font-mono text-slate-400 bg-white px-1.5 py-0.5 rounded border border-slate-200">
            ⌘K
          </span>
        </div>

        {/* Actions droite */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleNewChat}
            className="w-7 h-7 rounded-full bg-slate-900 hover:bg-slate-800 text-white flex items-center justify-center transition"
            title="Nouvelle discussion"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            className="p-1.5 rounded-lg hover:bg-slate-200/80 text-slate-600 transition"
            title={isFullscreen ? 'Réduire' : 'Plein écran'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* CORPS 2 COLONNES : INBOX / DISCUSSIONS + CONVERSATION CENTRALE    */}
      {/* ================================================================= */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* COLONNE GAUCHE : INBOX / DISCUSSIONS */}
        <div
          className={`${
            mobileShowList ? 'flex w-full' : 'hidden md:flex'
          } md:w-56 bg-[#F7F8FA] border-r border-slate-200/80 flex-col p-3 space-y-4 shrink-0`}
        >
          <div className="flex items-center justify-between px-1">
            <span className="text-sm font-bold text-slate-900">Inbox</span>
            <button
              type="button"
              onClick={handleNewChat}
              className="w-5 h-5 rounded-full bg-slate-900 text-white flex items-center justify-center"
              title="Nouvelle discussion"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-1 text-xs">
            <p className="px-2 py-1 text-[11px] font-bold text-slate-700 flex items-center justify-between">
              <span>Discussions</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </p>
            <button
              type="button"
              onClick={() => {
                setInboxFilter('ALL');
                setMobileShowList(false);
              }}
              className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between transition ${
                inboxFilter === 'ALL'
                  ? 'bg-slate-200/90 text-slate-900 font-bold'
                  : 'text-slate-600 hover:bg-slate-200/50'
              }`}
            >
              <span className="flex items-center gap-2">
                <Inbox className="w-3.5 h-3.5" />
                <span>Toutes</span>
              </span>
              <span className="text-[11px] text-slate-500">{sessions.length}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setInboxFilter('REPORTS');
                setMobileShowList(false);
              }}
              className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between transition ${
                inboxFilter === 'REPORTS'
                  ? 'bg-slate-200/90 text-slate-900 font-bold'
                  : 'text-slate-600 hover:bg-slate-200/50'
              }`}
            >
              <span className="flex items-center gap-2">
                <FileText className="w-3.5 h-3.5" />
                <span>Rapports</span>
              </span>
              <span className="text-[11px] text-slate-500">
                {sessions.filter((s) => s.category === 'REPORTS').length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setInboxFilter('INVOICES');
                setMobileShowList(false);
              }}
              className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between transition ${
                inboxFilter === 'INVOICES'
                  ? 'bg-slate-200/90 text-slate-900 font-bold'
                  : 'text-slate-600 hover:bg-slate-200/50'
              }`}
            >
              <span className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5" />
                <span>Factures</span>
              </span>
              <span className="text-[11px] text-slate-500">
                {sessions.filter((s) => s.category === 'INVOICES').length}
              </span>
            </button>

            <div className="pt-2 border-t border-slate-200/80 mt-2">
              <div className="px-2.5 py-1.5 text-slate-500 flex items-center gap-2">
                <Archive className="w-3.5 h-3.5" />
                <span>Archivés</span>
              </div>
            </div>
          </div>

          {/* Accès rapide aux discussions filtrées directement dans la colonne Discussions */}
          <div className="flex-1 overflow-y-auto pt-2 border-t border-slate-200/80 space-y-1">
            {filteredSessions.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setActiveSessionId(s.id);
                  setMobileShowList(false);
                }}
                className={`w-full text-left px-2.5 py-2 rounded-lg text-xs truncate transition ${
                  s.id === activeSession.id
                    ? 'bg-white text-slate-900 font-bold shadow-2xs border border-slate-200/80'
                    : 'text-slate-600 hover:bg-slate-200/50'
                }`}
              >
                {s.title}
              </button>
            ))}
          </div>
        </div>

        {/* ZONE DE CONVERSATION CENTRALE (BLANCHE & ÉPURÉE) */}
        <div
          className={`${
            mobileShowList ? 'hidden md:flex' : 'flex'
          } flex-1 bg-white flex-col min-w-0`}
        >
          {/* En-tête de la conversation */}
          <div className="h-12 px-4 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileShowList(true)}
                className="md:hidden p-1 -ml-1 rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <h1 className="text-sm font-bold text-slate-900 truncate">{activeSession.title}</h1>
            </div>

            <div className="flex items-center gap-2 text-slate-400">
              <Tag className="w-4 h-4 hover:text-slate-700 cursor-pointer" />
              <MoreHorizontal className="w-4 h-4 hover:text-slate-700 cursor-pointer" />
            </div>
          </div>

          {/* Flux des messages */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
            {activeSession.messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-2.5 ${
                    isUser ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {!isUser && (
                    <div className="w-7 h-7 rounded-full bg-slate-900 text-white flex items-center justify-center shrink-0 mt-1">
                      <Bot className="w-3.5 h-3.5" />
                    </div>
                  )}

                  <div className={`max-w-[82%] sm:max-w-[74%] space-y-1 ${isUser ? 'items-end flex flex-col' : ''}`}>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 px-1">
                      <span className="font-semibold text-slate-600">
                        {isUser ? activeSession.title : 'Mon comptable'}
                      </span>
                      <span>{msg.timestamp}</span>
                    </div>

                    <div
                      className={`rounded-2xl px-4 py-3 text-xs sm:text-[13px] leading-relaxed whitespace-pre-line ${
                        isUser
                          ? 'bg-[#F3F4F6] text-slate-900 rounded-tr-sm'
                          : 'bg-gradient-to-r from-[#DBEAFE] to-[#EDE9FE] text-slate-900 rounded-tl-sm'
                      }`}
                    >
                      {msg.audioUrl && (
                        <div className="mb-2.5 p-2 rounded-xl bg-white/80 border border-slate-200/80 flex items-center gap-2">
                          <Volume2 className="w-4 h-4 text-slate-700 shrink-0" />
                          <audio controls src={msg.audioUrl} className="h-8 w-full max-w-[230px]" />
                          {msg.audioDurationLabel && (
                            <span className="text-[10px] font-mono text-slate-500">
                              {msg.audioDurationLabel}
                            </span>
                          )}
                        </div>
                      )}

                      {msg.content}

                      {/* Document téléchargeable en PDF, Word et Excel */}
                      {msg.document && (
                        <div className="mt-3 rounded-xl bg-white/95 border border-slate-200/90 p-3 space-y-2.5 shadow-2xs">
                          <div>
                            <p className="text-xs font-bold text-slate-900">
                              {msg.document.title}
                            </p>
                            <p className="text-[11px] text-slate-500">{msg.document.subtitle}</p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => exportDocumentAsPdf(msg.document!)}
                              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1 transition"
                            >
                              <Download className="w-3 h-3" />
                              <span>PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => exportDocumentAsWord(msg.document!)}
                              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-[11px] font-bold inline-flex items-center gap-1 transition"
                            >
                              <FileText className="w-3 h-3 text-blue-700" />
                              <span>Word (.doc)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => exportDocumentAsExcel(msg.document!)}
                              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-[11px] font-bold inline-flex items-center gap-1 transition"
                            >
                              <FileSpreadsheet className="w-3 h-3 text-emerald-700" />
                              <span>Excel (.csv)</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {isUser && (
                    <div
                      className="w-7 h-7 rounded-full text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-1"
                      style={{ backgroundColor: activeSession.avatarBg }}
                    >
                      {activeSession.avatarLetter}
                    </div>
                  )}
                </div>
              );
            })}

            {isThinking && (
              <div className="flex justify-start items-center gap-2 text-xs text-slate-400">
                <span>Mon comptable rédige votre réponse...</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Zone basse : Carte Suggestion IA + Compositeur (EXACTEMENT COMME L'IMAGE) */}
          <div className="px-4 sm:px-6 pb-4 pt-2 space-y-2.5 bg-white">
            {/* Carte Suggestion IA pliable ("Use" + Copy / Refresh / Close) */}
            {showSuggestionBox && !isRecording && (
              <div className="rounded-xl border border-slate-200/90 bg-white p-3 shadow-2xs space-y-2">
                <p className="text-xs text-slate-700 leading-relaxed">{currentSuggestion}</p>
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => appendMessageAndRespond(currentSuggestion)}
                    className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold transition"
                  >
                    Utiliser
                  </button>
                  <div className="flex items-center gap-2 text-slate-400">
                    <button
                      type="button"
                      onClick={() => setInputText(currentSuggestion)}
                      className="hover:text-slate-700"
                      title="Copier dans le champ"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSuggestionIdx((prev) => prev + 1)}
                      className="hover:text-slate-700"
                      title="Autre suggestion"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSuggestionBox(false)}
                      className="hover:text-slate-700"
                      title="Fermer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Boîte de saisie ou enregistreur vocal */}
            {isRecording ? (
              <div className="rounded-xl border border-slate-300 bg-slate-50 p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-ping shrink-0" />
                  <span className="text-xs font-mono font-bold text-slate-900">
                    {formatTimer(recordingSeconds)}
                  </span>
                  <span className="text-xs text-slate-500 truncate">
                    {liveTranscript || 'Enregistrement vocal en cours...'}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={cancelAudioRecording}
                    className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={stopAndSendAudio}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Envoyer audio</span>
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSendText}
                className="rounded-xl border border-slate-200/90 bg-white p-3 space-y-2.5 focus-within:border-slate-400 transition"
              >
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Écrire un message (facture, journal, bilan, rapport détaillé ou concis)..."
                  className="w-full text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />

                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-2.5 text-slate-500">
                    <span className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                      Message <ChevronDown className="w-3 h-3" />
                    </span>
                    <button
                      type="button"
                      onClick={startAudioRecording}
                      className="p-1 rounded-md hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition"
                      title="Enregistrer et envoyer un audio"
                    >
                      <Mic className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSuggestionBox(true)}
                      className="p-1 rounded-md hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition"
                      title="Afficher une suggestion IA"
                    >
                      <Sparkles className="w-4 h-4" />
                    </button>
                    <Hash className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
                    <Paperclip className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
                  </div>

                  <button
                    type="submit"
                    disabled={!inputText.trim() || isThinking}
                    className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold transition"
                  >
                    Envoyer
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

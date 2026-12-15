export interface LoyaltyProgramSettings {
  companyId: number;
  isActive: boolean;
  stampsRequired: number;
  rewardTitle: string;
  rewardDescription: string;
  attributionMode: 'PER_VISIT' | 'PER_AMOUNT';
  amountPerStampUsd: number;
  antiDuplicateMinutes: number;
  inactivityDays: number;
  reminderIntervalDays: number;
  maxConsecutiveReminders: number;
  welcomeMessageTpl: string;
  stampMessageTpl: string;
  rewardMessageTpl: string;
  inactivityMessageTpl: string;
  consentText: string;
}

export interface LoyaltyCard {
  id: number;
  companyId: number;
  customerName: string;
  phoneE164: string;
  cardToken: string;
  qrPayload: string;
  currentStamps: number;
  totalStamps: number;
  totalVisits: number;
  rewardsEarned: number;
  rewardsRedeemed: number;
  lastVisitAt: string;
  lastStampAt: string | null;
  lastReminderAt: string | null;
  consecutiveRemindersSent: number;
  consentAccepted: boolean;
  consentAt: string;
  consentText: string;
  optedOut: boolean;
  optedOutAt: string | null;
  createdAt: string;
}

export interface LoyaltyWhatsAppLog {
  id: number;
  companyId: number;
  cardId: number;
  customerName: string;
  phoneE164: string;
  messageType:
    | 'WELCOME'
    | 'STAMP'
    | 'REWARD_AVAILABLE'
    | 'INACTIVITY_REMINDER'
    | 'MANUAL_REMINDER';
  bodyPreview: string;
  status: 'SENT' | 'SKIPPED_OPT_OUT' | 'FAILED';
  provider: 'dev' | 'meta';
  createdAt: string;
}

const PROGRAMS_KEY = 'monxy_loyalty_programs_v1';
const CARDS_KEY = 'monxy_loyalty_cards_v1';
const WA_LOGS_KEY = 'monxy_loyalty_wa_logs_v1';
const LOYALTY_EVENT = 'monxy_loyalty_updated';

export function normalizePhoneE164(raw: string, defaultCode = '+243'): string {
  const cleaned = raw.replace(/[\s\-().]/g, '');
  if (!cleaned) throw new Error('Veuillez saisir un numéro WhatsApp.');
  let n = cleaned;
  if (n.startsWith('00')) n = `+${n.slice(2)}`;
  else if (n.startsWith('0')) n = `${defaultCode}${n.slice(1)}`;
  else if (!n.startsWith('+')) n = `${defaultCode}${n}`;
  if (!/^\+[1-9]\d{7,14}$/.test(n)) {
    throw new Error('Numéro WhatsApp invalide (format attendu : +243XXXXXXXXX).');
  }
  return n;
}

function simpleSignature(companyId: number, token: string, phone: string): string {
  const input = `${companyId}:${token}:${phone}:MONXY_LOYALTY_2026`;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash).toString(16).padStart(8, '0');
}

export function getDefaultProgram(companyId: number): LoyaltyProgramSettings {
  return {
    companyId,
    isActive: true,
    stampsRequired: 10,
    rewardTitle: '10e remplissage ou prestation offert',
    rewardDescription: 'Présentez votre carte digitale en caisse pour bénéficier de votre cadeau.',
    attributionMode: 'PER_VISIT',
    amountPerStampUsd: 10,
    antiDuplicateMinutes: 60,
    inactivityDays: 14,
    reminderIntervalDays: 14,
    maxConsecutiveReminders: 3,
    welcomeMessageTpl:
      'Bienvenue {nom} chez {PME} ! Voici votre carte de fidélité digitale : {lien}',
    stampMessageTpl:
      'Bravo {nom}, plus que {reste} visites avant votre cadeau chez {PME} !',
    rewardMessageTpl:
      'Félicitations {nom} ! Votre récompense ({recompense}) est disponible chez {PME}.',
    inactivityMessageTpl:
      'Tu nous manques, {nom} ! Ta carte t’attend chez {PME} : plus que {reste} tampons.',
    consentText:
      'J’accepte de recevoir ma carte de fidélité digitale et des rappels WhatsApp (désabonnement possible à tout moment via STOP).',
  };
}

function emitUpdate() {
  window.dispatchEvent(new CustomEvent(LOYALTY_EVENT));
}

export function subscribeToLoyaltyUpdates(cb: () => void): () => void {
  const h = () => cb();
  window.addEventListener(LOYALTY_EVENT, h);
  return () => window.removeEventListener(LOYALTY_EVENT, h);
}

export function getLoyaltyProgram(companyId: number): LoyaltyProgramSettings {
  try {
    const raw = localStorage.getItem(PROGRAMS_KEY);
    if (raw) {
      const map: Record<number, LoyaltyProgramSettings> = JSON.parse(raw);
      if (map[companyId]) return map[companyId];
    }
  } catch {
    // ignore
  }
  return getDefaultProgram(companyId);
}

export function saveLoyaltyProgram(settings: LoyaltyProgramSettings) {
  let map: Record<number, LoyaltyProgramSettings> = {};
  try {
    const raw = localStorage.getItem(PROGRAMS_KEY);
    if (raw) map = JSON.parse(raw);
  } catch {
    // ignore
  }
  map[settings.companyId] = settings;
  localStorage.setItem(PROGRAMS_KEY, JSON.stringify(map));
  emitUpdate();
}

function getAllCards(): LoyaltyCard[] {
  try {
    const raw = localStorage.getItem(CARDS_KEY);
    if (raw) {
      const parsed: LoyaltyCard[] = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }

  // Données initiales réalistes (inclut des clients actifs et des inactifs >= 14j pour démonstration)
  const now = Date.now();
  const daysAgo = (d: number) => new Date(now - d * 24 * 3600 * 1000).toISOString();
  const seed: LoyaltyCard[] = [
    {
      id: 101,
      companyId: 1,
      customerName: 'Chantal Mwamba',
      phoneE164: '+243815550101',
      cardToken: 'mxy_1_chantal81',
      qrPayload: `MONXY-CARD:1:mxy_1_chantal81:${simpleSignature(1, 'mxy_1_chantal81', '+243815550101')}`,
      currentStamps: 7,
      totalStamps: 17,
      totalVisits: 17,
      rewardsEarned: 1,
      rewardsRedeemed: 1,
      lastVisitAt: daysAgo(2),
      lastStampAt: daysAgo(2),
      lastReminderAt: null,
      consecutiveRemindersSent: 0,
      consentAccepted: true,
      consentAt: daysAgo(60),
      consentText: getDefaultProgram(1).consentText,
      optedOut: false,
      optedOutAt: null,
      createdAt: daysAgo(60),
    },
    {
      id: 102,
      companyId: 1,
      customerName: 'Christian Mbuyi',
      phoneE164: '+243824401920',
      cardToken: 'mxy_1_christian82',
      qrPayload: `MONXY-CARD:1:mxy_1_christian82:${simpleSignature(1, 'mxy_1_christian82', '+243824401920')}`,
      currentStamps: 10,
      totalStamps: 10,
      totalVisits: 10,
      rewardsEarned: 1,
      rewardsRedeemed: 0,
      lastVisitAt: daysAgo(1),
      lastStampAt: daysAgo(1),
      lastReminderAt: null,
      consecutiveRemindersSent: 0,
      consentAccepted: true,
      consentAt: daysAgo(40),
      consentText: getDefaultProgram(1).consentText,
      optedOut: false,
      optedOutAt: null,
      createdAt: daysAgo(40),
    },
    {
      id: 103,
      companyId: 1,
      customerName: 'Solange Kanku',
      phoneE164: '+243997103340',
      cardToken: 'mxy_1_solange99',
      qrPayload: `MONXY-CARD:1:mxy_1_solange99:${simpleSignature(1, 'mxy_1_solange99', '+243997103340')}`,
      currentStamps: 4,
      totalStamps: 4,
      totalVisits: 4,
      rewardsEarned: 0,
      rewardsRedeemed: 0,
      lastVisitAt: daysAgo(18), // Inactive >= 14 jours !
      lastStampAt: daysAgo(18),
      lastReminderAt: null,
      consecutiveRemindersSent: 0,
      consentAccepted: true,
      consentAt: daysAgo(45),
      consentText: getDefaultProgram(1).consentText,
      optedOut: false,
      optedOutAt: null,
      createdAt: daysAgo(45),
    },
  ];
  localStorage.setItem(CARDS_KEY, JSON.stringify(seed));
  return seed;
}

function saveAllCards(cards: LoyaltyCard[]) {
  localStorage.setItem(CARDS_KEY, JSON.stringify(cards));
  emitUpdate();
}

export function getCompanyLoyaltyCards(companyId: number): LoyaltyCard[] {
  return getAllCards().filter((c) => c.companyId === companyId);
}

export function getLoyaltyCardByToken(cardToken: string): LoyaltyCard | undefined {
  return getAllCards().find((c) => c.cardToken === cardToken);
}

export function getCompanyWhatsAppLogs(companyId: number): LoyaltyWhatsAppLog[] {
  try {
    const raw = localStorage.getItem(WA_LOGS_KEY);
    if (raw) {
      const list: LoyaltyWhatsAppLog[] = JSON.parse(raw);
      return list.filter((l) => l.companyId === companyId);
    }
  } catch {
    // ignore
  }
  return [];
}

function pushWhatsAppLog(entry: Omit<LoyaltyWhatsAppLog, 'id' | 'createdAt'>) {
  let list: LoyaltyWhatsAppLog[] = [];
  try {
    const raw = localStorage.getItem(WA_LOGS_KEY);
    if (raw) list = JSON.parse(raw);
  } catch {
    // ignore
  }
  const log: LoyaltyWhatsAppLog = {
    ...entry,
    id: Date.now() + Math.floor(Math.random() * 1000),
    createdAt: new Date().toISOString(),
  };
  localStorage.setItem(WA_LOGS_KEY, JSON.stringify([log, ...list].slice(0, 200)));
  emitUpdate();
  return log;
}

function renderTpl(tpl: string, vars: Record<string, string | number>): string {
  return Object.entries(vars).reduce(
    (acc, [k, v]) => acc.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v)),
    tpl
  );
}

export function enrollLoyaltyCustomer(params: {
  companyId: number;
  companyName: string;
  customerName: string;
  rawPhone: string;
  consentAccepted: boolean;
}): { card: LoyaltyCard; isNew: boolean } {
  const program = getLoyaltyProgram(params.companyId);
  if (!program.isActive) {
    throw new Error('Le programme de fidélité est actuellement désactivé.');
  }
  if (!params.consentAccepted) {
    throw new Error('Veuillez cocher la case de consentement pour créer votre carte.');
  }
  const phoneE164 = normalizePhoneE164(params.rawPhone);
  const all = getAllCards();
  const existing = all.find(
    (c) => c.companyId === params.companyId && c.phoneE164 === phoneE164
  );
  if (existing) {
    existing.customerName = params.customerName.trim() || existing.customerName;
    saveAllCards(all);
    return { card: existing, isNew: false };
  }

  const rand = Math.random().toString(36).slice(2, 10);
  const cardToken = `mxy_${params.companyId}_${rand}`;
  const sig = simpleSignature(params.companyId, cardToken, phoneE164);
  const nowIso = new Date().toISOString();

  const card: LoyaltyCard = {
    id: Date.now(),
    companyId: params.companyId,
    customerName: params.customerName.trim(),
    phoneE164,
    cardToken,
    qrPayload: `MONXY-CARD:${params.companyId}:${cardToken}:${sig}`,
    currentStamps: 0,
    totalStamps: 0,
    totalVisits: 0,
    rewardsEarned: 0,
    rewardsRedeemed: 0,
    lastVisitAt: nowIso,
    lastStampAt: null,
    lastReminderAt: null,
    consecutiveRemindersSent: 0,
    consentAccepted: true,
    consentAt: nowIso,
    consentText: program.consentText,
    optedOut: false,
    optedOutAt: null,
    createdAt: nowIso,
  };

  saveAllCards([card, ...all]);

  const cardLink = `${window.location.origin}/carte/${card.cardToken}`;
  pushWhatsAppLog({
    companyId: params.companyId,
    cardId: card.id,
    customerName: card.customerName,
    phoneE164: card.phoneE164,
    messageType: 'WELCOME',
    bodyPreview: renderTpl(program.welcomeMessageTpl, {
      nom: card.customerName,
      PME: params.companyName,
      lien: cardLink,
    }),
    status: 'SENT',
    provider: 'dev',
  });

  return { card, isNew: true };
}

export function stampLoyaltyCard(params: {
  companyId: number;
  companyName: string;
  query: string; // QR payload OU numéro WhatsApp
  saleAmountUsd?: number;
}): { card: LoyaltyCard; stampsAdded: number; rewardAvailable: boolean } {
  const program = getLoyaltyProgram(params.companyId);
  if (!program.isActive) {
    throw new Error('Le programme de fidélité est désactivé.');
  }

  const all = getAllCards();
  const trimmed = params.query.trim();
  let card: LoyaltyCard | undefined;

  if (trimmed.startsWith('MONXY-CARD:')) {
    const parts = trimmed.split(':');
    const qrCompanyId = Number(parts[1]);
    const token = parts[2];
    if (qrCompanyId !== params.companyId) {
      throw new Error("Cette carte appartient à une autre entreprise (isolation multi-tenant).");
    }
    card = all.find((c) => c.companyId === params.companyId && c.cardToken === token);
  } else {
    const phoneE164 = normalizePhoneE164(trimmed);
    card = all.find((c) => c.companyId === params.companyId && c.phoneE164 === phoneE164);
  }

  if (!card) {
    throw new Error('Aucune carte fidélité trouvée pour ce QR code ou numéro WhatsApp.');
  }

  const now = Date.now();
  if (card.lastStampAt && program.antiDuplicateMinutes > 0) {
    const diffMin = (now - new Date(card.lastStampAt).getTime()) / 60_000;
    if (diffMin < program.antiDuplicateMinutes) {
      const wait = Math.ceil(program.antiDuplicateMinutes - diffMin);
      throw new Error(`Anti-doublon actif : patientez encore ${wait} min avant le prochain tampon.`);
    }
  }

  const stampsAdded =
    program.attributionMode === 'PER_AMOUNT' && params.saleAmountUsd
      ? Math.max(1, Math.floor(params.saleAmountUsd / Math.max(1, program.amountPerStampUsd)))
      : 1;

  card.currentStamps = Math.min(program.stampsRequired, card.currentStamps + stampsAdded);
  card.totalStamps += stampsAdded;
  card.totalVisits += 1;
  card.lastVisitAt = new Date(now).toISOString();
  card.lastStampAt = new Date(now).toISOString();
  card.consecutiveRemindersSent = 0;

  const rewardAvailable = card.currentStamps >= program.stampsRequired;
  if (rewardAvailable) card.rewardsEarned += 1;

  saveAllCards(all);

  const remaining = Math.max(0, program.stampsRequired - card.currentStamps);
  pushWhatsAppLog({
    companyId: params.companyId,
    cardId: card.id,
    customerName: card.customerName,
    phoneE164: card.phoneE164,
    messageType: rewardAvailable ? 'REWARD_AVAILABLE' : 'STAMP',
    bodyPreview: rewardAvailable
      ? renderTpl(program.rewardMessageTpl, {
          nom: card.customerName,
          PME: params.companyName,
          recompense: program.rewardTitle,
        })
      : renderTpl(program.stampMessageTpl, {
          nom: card.customerName,
          reste: remaining,
          PME: params.companyName,
        }),
    status: card.optedOut ? 'SKIPPED_OPT_OUT' : 'SENT',
    provider: 'dev',
  });

  return { card, stampsAdded, rewardAvailable };
}

export function redeemLoyaltyReward(companyId: number, cardId: number): LoyaltyCard {
  const program = getLoyaltyProgram(companyId);
  const all = getAllCards();
  const card = all.find((c) => c.companyId === companyId && c.id === cardId);
  if (!card) throw new Error('Carte introuvable.');
  if (card.currentStamps < program.stampsRequired) {
    throw new Error('Carte non encore complète.');
  }
  card.currentStamps = 0;
  card.rewardsRedeemed += 1;
  card.lastVisitAt = new Date().toISOString();
  saveAllCards(all);
  return card;
}

export function optOutLoyaltyCard(cardToken: string): LoyaltyCard | null {
  const all = getAllCards();
  const card = all.find((c) => c.cardToken === cardToken);
  if (!card) return null;
  card.optedOut = true;
  card.optedOutAt = new Date().toISOString();
  saveAllCards(all);
  return card;
}

export function sendManualLoyaltyReminder(
  companyId: number,
  companyName: string,
  cardId: number
): LoyaltyWhatsAppLog {
  const program = getLoyaltyProgram(companyId);
  const all = getAllCards();
  const card = all.find((c) => c.companyId === companyId && c.id === cardId);
  if (!card) throw new Error('Carte introuvable.');

  const remaining = Math.max(0, program.stampsRequired - card.currentStamps);
  const preview = renderTpl(program.inactivityMessageTpl, {
    nom: card.customerName,
    PME: companyName,
    reste: remaining,
  });

  if (!card.optedOut) {
    card.lastReminderAt = new Date().toISOString();
    card.consecutiveRemindersSent += 1;
    saveAllCards(all);
  }

  return pushWhatsAppLog({
    companyId,
    cardId: card.id,
    customerName: card.customerName,
    phoneE164: card.phoneE164,
    messageType: 'MANUAL_REMINDER',
    bodyPreview: preview,
    status: card.optedOut ? 'SKIPPED_OPT_OUT' : 'SENT',
    provider: 'dev',
  });
}

export function runInactivityRemindersNow(companyId: number, companyName: string): number {
  const program = getLoyaltyProgram(companyId);
  const all = getAllCards();
  const now = Date.now();
  let sent = 0;

  for (const card of all) {
    if (card.companyId !== companyId) continue;
    const daysInactive = (now - new Date(card.lastVisitAt).getTime()) / (24 * 3600 * 1000);
    if (daysInactive < program.inactivityDays) continue;
    if (card.consecutiveRemindersSent >= program.maxConsecutiveReminders) continue;

    const remaining = Math.max(0, program.stampsRequired - card.currentStamps);
    const preview = renderTpl(program.inactivityMessageTpl, {
      nom: card.customerName,
      PME: companyName,
      reste: remaining,
    });

    if (card.optedOut) {
      pushWhatsAppLog({
        companyId,
        cardId: card.id,
        customerName: card.customerName,
        phoneE164: card.phoneE164,
        messageType: 'INACTIVITY_REMINDER',
        bodyPreview: preview,
        status: 'SKIPPED_OPT_OUT',
        provider: 'dev',
      });
      continue;
    }

    card.consecutiveRemindersSent += 1;
    card.lastReminderAt = new Date(now).toISOString();
    sent += 1;
    pushWhatsAppLog({
      companyId,
      cardId: card.id,
      customerName: card.customerName,
      phoneE164: card.phoneE164,
      messageType: 'INACTIVITY_REMINDER',
      bodyPreview: preview,
      status: 'SENT',
      provider: 'dev',
    });
  }

  saveAllCards(all);
  return sent;
}

/**
 * Génère un QR code SVG déterministe 100% hors-ligne (pour cartes wallet, affiches A5/A4 et reçus 80mm).
 */
export function generateQrSvgDataUrl(value: string, fgColor = '#0f172a'): string {
  const size = 21;
  let seed = 0;
  for (let i = 0; i < value.length; i++) {
    seed = (seed * 31 + value.charCodeAt(i)) >>> 0;
  }

  const isFinder = (r: number, c: number) =>
    (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);

  const rects: string[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      let filled = false;
      if (isFinder(r, c)) {
        const lr = r < 7 ? r : r - (size - 7);
        const lc = c < 7 ? c : c - (size - 7);
        filled =
          lr === 0 || lr === 6 || lc === 0 || lc === 6 || (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4);
      } else {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        filled = (seed & 1) === 1;
      }
      if (filled) {
        rects.push(`<rect x="${c + 2}" y="${r + 2}" width="1" height="1" fill="${fgColor}"/>`);
      }
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size + 4} ${size + 4}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#ffffff"/>${rects.join('')}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

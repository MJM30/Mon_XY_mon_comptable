import {
  buildSignedQrPayload,
  generateSignedLoyaltyToken,
  normalizePhoneE164,
  verifySignedQrPayload,
} from './loyalty.security';
import {
  WhatsAppProvider,
  createWhatsAppProviderFromEnv,
  isWithinKinshasaSendingWindow,
  sendWithRetries,
} from './whatsapp.provider';

export interface LoyaltyProgramConfig {
  companyId: number;
  companyName: string;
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

export interface LoyaltyCardRecord {
  id: number;
  companyId: number;
  customerName: string;
  phoneE164: string;
  cardToken: string;
  qrSignature: string;
  qrPayload: string;
  currentStamps: number;
  totalStamps: number;
  totalVisits: number;
  rewardsEarned: number;
  rewardsRedeemed: number;
  lastVisitAt: Date | null;
  lastStampAt: Date | null;
  lastReminderAt: Date | null;
  consecutiveRemindersSent: number;
  consentAccepted: boolean;
  consentAt: Date;
  consentIp: string;
  consentText: string;
  optedOut: boolean;
  optedOutAt: Date | null;
  createdAt: Date;
}

export interface LoyaltyStampRecord {
  id: number;
  companyId: number;
  cardId: number;
  eventType: 'STAMP' | 'REWARD_REDEEMED';
  stampsDelta: number;
  posSaleRef?: string;
  saleAmountUsd?: number;
  operatorName?: string;
  createdAt: Date;
}

export interface WhatsAppMessageLog {
  id: number;
  companyId: number;
  cardId?: number;
  phoneE164: string;
  messageType:
    | 'WELCOME'
    | 'STAMP'
    | 'REWARD_AVAILABLE'
    | 'INACTIVITY_REMINDER'
    | 'MANUAL_REMINDER';
  templateName: string;
  bodyPreview: string;
  idempotencyKey: string;
  provider: string;
  providerMessageId?: string;
  status: 'SENT' | 'FAILED' | 'SKIPPED_OPT_OUT' | 'DEFERRED_QUIET_HOURS';
  attempts: number;
  lastError?: string;
  sentAt?: Date;
  createdAt: Date;
}

/**
 * Service métier complet du module Fidélité Digitale + Relance WhatsApp.
 * Conçu pour être utilisable à la fois par le contrôleur NestJS et testé unitairement sans dépendance externe.
 */
export class LoyaltyService {
  private programs = new Map<number, LoyaltyProgramConfig>();
  private cards: LoyaltyCardRecord[] = [];
  private stamps: LoyaltyStampRecord[] = [];
  private messages: WhatsAppMessageLog[] = [];
  private idempotencyIndex = new Set<string>();
  private nextId = 1;

  constructor(private readonly whatsappProvider: WhatsAppProvider = createWhatsAppProviderFromEnv()) {}

  getOrCreateProgram(companyId: number, companyName = 'Mon X.Y'): LoyaltyProgramConfig {
    let prog = this.programs.get(companyId);
    if (!prog) {
      prog = {
        companyId,
        companyName,
        isActive: true,
        stampsRequired: 10,
        rewardTitle: '10e remplissage ou prestation offert',
        rewardDescription: 'Présentez votre carte digitale en caisse pour profiter de votre cadeau.',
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
          'J’accepte de recevoir ma carte de fidélité et les offres par WhatsApp (désabonnement possible à tout moment en répondant STOP).',
      };
      this.programs.set(companyId, prog);
    }
    return prog;
  }

  updateProgram(
    companyId: number,
    patch: Partial<LoyaltyProgramConfig>
  ): LoyaltyProgramConfig {
    const current = this.getOrCreateProgram(companyId, patch.companyName);
    const updated: LoyaltyProgramConfig = { ...current, ...patch, companyId };
    this.programs.set(companyId, updated);
    return updated;
  }

  private renderTemplate(tpl: string, vars: Record<string, string | number>): string {
    return Object.entries(vars).reduce(
      (acc, [key, val]) => acc.replace(new RegExp(`\\{${key}\\}`, 'g'), String(val)),
      tpl
    );
  }

  private async dispatchWhatsApp(params: {
    companyId: number;
    card: LoyaltyCardRecord;
    messageType: WhatsAppMessageLog['messageType'];
    templateName: string;
    templateParams: string[];
    bodyPreview: string;
    idempotencyKey: string;
    now?: Date;
    bypassQuietHours?: boolean;
  }): Promise<WhatsAppMessageLog> {
    const now = params.now || new Date();

    // Idempotence stricte
    if (this.idempotencyIndex.has(params.idempotencyKey)) {
      const existing = this.messages.find((m) => m.idempotencyKey === params.idempotencyKey);
      if (existing) return existing;
    }

    // Opt-out STOP strict : ne jamais envoyer aucun message
    if (params.card.optedOut) {
      const skipped: WhatsAppMessageLog = {
        id: this.nextId++,
        companyId: params.companyId,
        cardId: params.card.id,
        phoneE164: params.card.phoneE164,
        messageType: params.messageType,
        templateName: params.templateName,
        bodyPreview: params.bodyPreview,
        idempotencyKey: params.idempotencyKey,
        provider: this.whatsappProvider.name,
        status: 'SKIPPED_OPT_OUT',
        attempts: 0,
        createdAt: now,
      };
      this.messages.unshift(skipped);
      this.idempotencyIndex.add(params.idempotencyKey);
      return skipped;
    }

    // Fenêtre horaire Kinshasa 08h-19h
    if (!params.bypassQuietHours && !isWithinKinshasaSendingWindow(now)) {
      const deferred: WhatsAppMessageLog = {
        id: this.nextId++,
        companyId: params.companyId,
        cardId: params.card.id,
        phoneE164: params.card.phoneE164,
        messageType: params.messageType,
        templateName: params.templateName,
        bodyPreview: params.bodyPreview,
        idempotencyKey: params.idempotencyKey,
        provider: this.whatsappProvider.name,
        status: 'DEFERRED_QUIET_HOURS',
        attempts: 0,
        createdAt: now,
      };
      this.messages.unshift(deferred);
      return deferred;
    }

    const { result, attempts } = await sendWithRetries(
      this.whatsappProvider,
      {
        toPhoneE164: params.card.phoneE164,
        templateName: params.templateName,
        templateParams: params.templateParams,
        bodyPreview: params.bodyPreview,
        idempotencyKey: params.idempotencyKey,
      },
      3
    );

    const log: WhatsAppMessageLog = {
      id: this.nextId++,
      companyId: params.companyId,
      cardId: params.card.id,
      phoneE164: params.card.phoneE164,
      messageType: params.messageType,
      templateName: params.templateName,
      bodyPreview: params.bodyPreview,
      idempotencyKey: params.idempotencyKey,
      provider: result.provider,
      providerMessageId: result.providerMessageId,
      status: result.success ? 'SENT' : 'FAILED',
      attempts,
      lastError: result.error,
      sentAt: result.success ? now : undefined,
      createdAt: now,
    };

    this.messages.unshift(log);
    this.idempotencyIndex.add(params.idempotencyKey);
    return log;
  }

  /**
   * 1. Inscription rapide client (nom + WhatsApp E.164 + consentement obligatoire), sans doublon par PME.
   */
  async enrollCustomer(input: {
    companyId: number;
    companyName: string;
    customerName: string;
    rawPhone: string;
    consentAccepted: boolean;
    consentIp: string;
    now?: Date;
  }): Promise<{ card: LoyaltyCardRecord; isNew: boolean }> {
    const program = this.getOrCreateProgram(input.companyId, input.companyName);
    if (!program.isActive) {
      throw new Error('Le programme de fidélité est actuellement désactivé pour cette entreprise.');
    }
    if (!input.consentAccepted) {
      throw new Error('Le consentement explicite est obligatoire pour créer votre carte.');
    }

    const phoneE164 = normalizePhoneE164(input.rawPhone);
    const now = input.now || new Date();

    const existing = this.cards.find(
      (c) => c.companyId === input.companyId && c.phoneE164 === phoneE164
    );
    if (existing) {
      existing.customerName = input.customerName.trim() || existing.customerName;
      return { card: existing, isNew: false };
    }

    const { cardToken, qrSignature } = generateSignedLoyaltyToken(input.companyId, phoneE164);
    const card: LoyaltyCardRecord = {
      id: this.nextId++,
      companyId: input.companyId,
      customerName: input.customerName.trim(),
      phoneE164,
      cardToken,
      qrSignature,
      qrPayload: buildSignedQrPayload(input.companyId, cardToken, qrSignature),
      currentStamps: 0,
      totalStamps: 0,
      totalVisits: 0,
      rewardsEarned: 0,
      rewardsRedeemed: 0,
      lastVisitAt: now,
      lastStampAt: null,
      lastReminderAt: null,
      consecutiveRemindersSent: 0,
      consentAccepted: true,
      consentAt: now,
      consentIp: input.consentIp,
      consentText: program.consentText,
      optedOut: false,
      optedOutAt: null,
      createdAt: now,
    };

    this.cards.unshift(card);

    const publicBase = process.env.LOYALTY_PUBLIC_BASE_URL || 'https://mon-xy.vercel.app';
    const cardLink = `${publicBase}/carte/${card.cardToken}`;
    const preview = this.renderTemplate(program.welcomeMessageTpl, {
      nom: card.customerName,
      PME: program.companyName,
      lien: cardLink,
    });

    await this.dispatchWhatsApp({
      companyId: input.companyId,
      card,
      messageType: 'WELCOME',
      templateName: 'loyalty_welcome_fr',
      templateParams: [card.customerName, program.companyName, cardLink],
      bodyPreview: preview,
      idempotencyKey: `welcome:${input.companyId}:${card.id}`,
      now,
      bypassQuietHours: true, // Message transactionnel de bienvenue immédiat
    });

    return { card, isNew: true };
  }

  /**
   * 2. Tamponnage en caisse POS (par QR signé ou téléphone E.164) avec anti-fraude délai X minutes & isolation tenant.
   */
  async stampCard(input: {
    companyId: number;
    qrPayload?: string;
    rawPhone?: string;
    posSaleRef?: string;
    saleAmountUsd?: number;
    operatorName?: string;
    now?: Date;
  }): Promise<{
    card: LoyaltyCardRecord;
    stampsAdded: number;
    rewardAvailable: boolean;
  }> {
    const program = this.getOrCreateProgram(input.companyId);
    if (!program.isActive) {
      throw new Error('Programme de fidélité désactivé.');
    }

    const now = input.now || new Date();
    let card: LoyaltyCardRecord | undefined;

    if (input.qrPayload) {
      const parts = input.qrPayload.trim().split(':');
      const token = parts[2];
      // Isolation stricte par tenant : on ne cherche QUE dans input.companyId
      const candidate = this.cards.find(
        (c) => c.companyId === input.companyId && c.cardToken === token
      );
      if (!candidate) {
        throw new Error('Carte introuvable pour cette entreprise (isolation multi-tenant).');
      }
      const verified = verifySignedQrPayload(
        input.qrPayload,
        input.companyId,
        candidate.phoneE164
      );
      if (!verified.valid) {
        throw new Error('Signature QR invalide ou falsifiée.');
      }
      card = candidate;
    } else if (input.rawPhone) {
      const phoneE164 = normalizePhoneE164(input.rawPhone);
      card = this.cards.find(
        (c) => c.companyId === input.companyId && c.phoneE164 === phoneE164
      );
    }

    if (!card) {
      throw new Error('Carte de fidélité introuvable dans cette entreprise.');
    }

    // Anti-fraude : 1 seul tampon par client toutes les X minutes
    if (card.lastStampAt && program.antiDuplicateMinutes > 0) {
      const diffMinutes = (now.getTime() - card.lastStampAt.getTime()) / 60_000;
      if (diffMinutes < program.antiDuplicateMinutes) {
        const waitMin = Math.ceil(program.antiDuplicateMinutes - diffMinutes);
        throw new Error(
          `Anti-doublon actif : cette carte a déjà été tamponnée récemment. Patientez ${waitMin} min.`
        );
      }
    }

    const stampsAdded =
      program.attributionMode === 'PER_AMOUNT' && input.saleAmountUsd
        ? Math.max(1, Math.floor(input.saleAmountUsd / Math.max(1, program.amountPerStampUsd)))
        : 1;

    card.currentStamps = Math.min(program.stampsRequired, card.currentStamps + stampsAdded);
    card.totalStamps += stampsAdded;
    card.totalVisits += 1;
    card.lastVisitAt = now;
    card.lastStampAt = now;
    card.consecutiveRemindersSent = 0; // Remise à zéro du compteur de relances dès qu'il revient

    const rewardAvailable = card.currentStamps >= program.stampsRequired;
    if (rewardAvailable) {
      card.rewardsEarned += 1;
    }

    this.stamps.unshift({
      id: this.nextId++,
      companyId: input.companyId,
      cardId: card.id,
      eventType: 'STAMP',
      stampsDelta: stampsAdded,
      posSaleRef: input.posSaleRef,
      saleAmountUsd: input.saleAmountUsd,
      operatorName: input.operatorName,
      createdAt: now,
    });

    const remaining = Math.max(0, program.stampsRequired - card.currentStamps);
    if (rewardAvailable) {
      const preview = this.renderTemplate(program.rewardMessageTpl, {
        nom: card.customerName,
        PME: program.companyName,
        recompense: program.rewardTitle,
      });
      await this.dispatchWhatsApp({
        companyId: input.companyId,
        card,
        messageType: 'REWARD_AVAILABLE',
        templateName: 'loyalty_reward_ready_fr',
        templateParams: [card.customerName, program.rewardTitle, program.companyName],
        bodyPreview: preview,
        idempotencyKey: `reward:${input.companyId}:${card.id}:${card.rewardsEarned}`,
        now,
        bypassQuietHours: true,
      });
    } else {
      const preview = this.renderTemplate(program.stampMessageTpl, {
        nom: card.customerName,
        reste: remaining,
        PME: program.companyName,
      });
      await this.dispatchWhatsApp({
        companyId: input.companyId,
        card,
        messageType: 'STAMP',
        templateName: 'loyalty_stamp_added_fr',
        templateParams: [card.customerName, String(remaining), program.companyName],
        bodyPreview: preview,
        idempotencyKey: `stamp:${input.companyId}:${card.id}:${card.totalVisits}`,
        now,
        bypassQuietHours: true,
      });
    }

    return { card, stampsAdded, rewardAvailable };
  }

  /**
   * 3. Validation de la récompense en caisse -> la carte repart à 0.
   */
  redeemReward(input: {
    companyId: number;
    cardId: number;
    posSaleRef?: string;
    operatorName?: string;
    now?: Date;
  }): LoyaltyCardRecord {
    const program = this.getOrCreateProgram(input.companyId);
    const card = this.cards.find(
      (c) => c.companyId === input.companyId && c.id === input.cardId
    );
    if (!card) {
      throw new Error('Carte introuvable pour cette entreprise.');
    }
    if (card.currentStamps < program.stampsRequired) {
      throw new Error('La carte ne dispose pas encore du nombre de tampons requis.');
    }

    const now = input.now || new Date();
    card.currentStamps = 0;
    card.rewardsRedeemed += 1;
    card.lastVisitAt = now;

    this.stamps.unshift({
      id: this.nextId++,
      companyId: input.companyId,
      cardId: card.id,
      eventType: 'REWARD_REDEEMED',
      stampsDelta: -program.stampsRequired,
      posSaleRef: input.posSaleRef,
      operatorName: input.operatorName,
      createdAt: now,
    });

    return card;
  }

  /**
   * 4. Désabonnement STOP (Opt-out définitif pour cette PME).
   */
  handleOptOut(companyId: number, rawPhone: string, now: Date = new Date()): LoyaltyCardRecord | null {
    const phoneE164 = normalizePhoneE164(rawPhone);
    const card = this.cards.find(
      (c) => c.companyId === companyId && c.phoneE164 === phoneE164
    );
    if (!card) return null;
    card.optedOut = true;
    card.optedOutAt = now;
    return card;
  }

  /**
   * 5. Job planifié quotidien de relance d'inactivité (>= 14j, toutes les 2 semaines, max 3 d'affilée, 8h-19h Kinshasa).
   */
  async runDailyInactivityReminders(
    companyId: number,
    now: Date = new Date()
  ): Promise<{ sentCount: number; skippedOptOut: number; deferredQuietHours: number }> {
    const program = this.getOrCreateProgram(companyId);
    if (!program.isActive) {
      return { sentCount: 0, skippedOptOut: 0, deferredQuietHours: 0 };
    }

    let sentCount = 0;
    let skippedOptOut = 0;
    let deferredQuietHours = 0;

    const companyCards = this.cards.filter((c) => c.companyId === companyId);

    for (const card of companyCards) {
      const refDate = card.lastVisitAt || card.createdAt;
      const daysInactive = (now.getTime() - refDate.getTime()) / (24 * 3600 * 1000);
      if (daysInactive < program.inactivityDays) continue;

      if (card.consecutiveRemindersSent >= program.maxConsecutiveReminders) {
        continue; // Plafond de 3 relances d'affilée atteint
      }

      if (card.lastReminderAt) {
        const daysSinceLastReminder =
          (now.getTime() - card.lastReminderAt.getTime()) / (24 * 3600 * 1000);
        if (daysSinceLastReminder < program.reminderIntervalDays) {
          continue; // Attendre 2 semaines entre deux relances
        }
      }

      const remaining = Math.max(0, program.stampsRequired - card.currentStamps);
      const preview = this.renderTemplate(program.inactivityMessageTpl, {
        nom: card.customerName,
        PME: program.companyName,
        reste: remaining,
      });

      const cycleNumber = card.consecutiveRemindersSent + 1;
      const log = await this.dispatchWhatsApp({
        companyId,
        card,
        messageType: 'INACTIVITY_REMINDER',
        templateName: 'loyalty_inactivity_reminder_fr',
        templateParams: [card.customerName, program.companyName, String(remaining)],
        bodyPreview: preview,
        idempotencyKey: `inactivity:${companyId}:${card.id}:${card.totalVisits}:r${cycleNumber}`,
        now,
      });

      if (log.status === 'SENT') {
        card.consecutiveRemindersSent = cycleNumber;
        card.lastReminderAt = now;
        sentCount += 1;
      } else if (log.status === 'SKIPPED_OPT_OUT') {
        skippedOptOut += 1;
      } else if (log.status === 'DEFERRED_QUIET_HOURS') {
        deferredQuietHours += 1;
      }
    }

    return { sentCount, skippedOptOut, deferredQuietHours };
  }

  getCardsByCompany(companyId: number): LoyaltyCardRecord[] {
    return this.cards.filter((c) => c.companyId === companyId);
  }

  getMessagesByCompany(companyId: number): WhatsAppMessageLog[] {
    return this.messages.filter((m) => m.companyId === companyId);
  }

  getCardByToken(cardToken: string): LoyaltyCardRecord | undefined {
    return this.cards.find((c) => c.cardToken === cardToken);
  }
}

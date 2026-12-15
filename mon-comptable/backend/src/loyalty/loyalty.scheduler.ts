import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { LoyaltyService } from './loyalty.service';
import { isWithinKinshasaSendingWindow } from './whatsapp.provider';

/**
 * Job planifié quotidien de relance d'inactivité WhatsApp.
 * - S'exécute automatiquement toutes les heures et déclenche les relances uniquement
 *   entre 08h00 et 19h00 (heure de Kinshasa, Africa/Kinshasa).
 * - Respecte le délai d'inactivité (>= 14j), la répétition toutes les 2 semaines,
 *   le plafond strict de 3 relances consécutives, l'idempotence et l'opt-out STOP.
 */
@Injectable()
export class LoyaltyScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LoyaltyScheduler.name);
  private intervalHandle: ReturnType<typeof setInterval> | null = null;
  private activeCompanyIds: number[] = [1, 2, 3, 4, 5];

  constructor(private readonly loyaltyService: LoyaltyService) {}

  onModuleInit() {
    // Vérification horaire (toutes les 60 minutes)
    this.intervalHandle = setInterval(() => {
      void this.runScheduledCycle();
    }, 60 * 60 * 1000);
    this.logger.log(
      'Job planifié de relance WhatsApp (Fidélité) démarré — fenêtre Africa/Kinshasa 08h-19h.'
    );
  }

  onModuleDestroy() {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
  }

  setTrackedCompanies(companyIds: number[]) {
    this.activeCompanyIds = companyIds;
  }

  async runScheduledCycle(now: Date = new Date()): Promise<{
    executed: boolean;
    reason?: string;
    totals: { sentCount: number; skippedOptOut: number; deferredQuietHours: number };
  }> {
    if (!isWithinKinshasaSendingWindow(now)) {
      this.logger.debug(
        'Relance WhatsApp différée : hors plage horaire autorisée (08h00-19h00 Africa/Kinshasa).'
      );
      return {
        executed: false,
        reason: 'OUTSIDE_KINSHASA_WINDOW',
        totals: { sentCount: 0, skippedOptOut: 0, deferredQuietHours: 0 },
      };
    }

    const totals = { sentCount: 0, skippedOptOut: 0, deferredQuietHours: 0 };

    for (const companyId of this.activeCompanyIds) {
      const res = await this.loyaltyService.runDailyInactivityReminders(companyId, now);
      totals.sentCount += res.sentCount;
      totals.skippedOptOut += res.skippedOptOut;
      totals.deferredQuietHours += res.deferredQuietHours;
    }

    this.logger.log(
      `Cycle relances WhatsApp terminé : ${totals.sentCount} envoyé(s), ${totals.skippedOptOut} opt-out ignoré(s).`
    );

    return { executed: true, totals };
  }
}

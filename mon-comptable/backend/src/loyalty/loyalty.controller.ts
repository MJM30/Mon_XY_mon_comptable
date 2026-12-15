import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { LoyaltyService } from './loyalty.service';
import { checkPublicEnrollmentRateLimit } from './loyalty.security';

@Controller('loyalty')
export class LoyaltyController {
  constructor(private readonly loyaltyService: LoyaltyService) {}

  // =========================================================================
  // 1. PORTAIL PUBLIC CLIENT (AUCUNE DONNÉE COMPTABLE EXPOSÉE)
  // =========================================================================
  @Post('public/:companyId/enroll')
  async publicEnroll(
    @Param('companyId') companyIdParam: string,
    @Body()
    body: {
      companyName?: string;
      customerName: string;
      phone: string;
      consentAccepted: boolean;
    },
    @Req() req: any
  ) {
    const ip = req?.ip || req?.headers?.['x-forwarded-for'] || '127.0.0.1';
    if (!checkPublicEnrollmentRateLimit(String(ip))) {
      throw new HttpException(
        'Trop de tentatives d’inscription. Veuillez réessayer dans 1 minute.',
        HttpStatus.TOO_MANY_REQUESTS
      );
    }
    try {
      const companyId = Number(companyIdParam);
      const { card, isNew } = await this.loyaltyService.enrollCustomer({
        companyId,
        companyName: body.companyName || 'Mon X.Y',
        customerName: body.customerName,
        rawPhone: body.phone,
        consentAccepted: Boolean(body.consentAccepted),
        consentIp: String(ip),
      });
      const program = this.loyaltyService.getOrCreateProgram(companyId);
      return {
        isNew,
        card: {
          cardToken: card.cardToken,
          qrPayload: card.qrPayload,
          customerName: card.customerName,
          currentStamps: card.currentStamps,
          stampsRequired: program.stampsRequired,
          totalVisits: card.totalVisits,
          rewardsEarned: card.rewardsEarned,
          rewardTitle: program.rewardTitle,
        },
      };
    } catch (err: any) {
      throw new BadRequestException(err.message);
    }
  }

  @Get('public/card/:cardToken')
  getPublicCard(@Param('cardToken') cardToken: string) {
    const card = this.loyaltyService.getCardByToken(cardToken);
    if (!card) {
      throw new HttpException('Carte de fidélité introuvable.', HttpStatus.NOT_FOUND);
    }
    const program = this.loyaltyService.getOrCreateProgram(card.companyId);
    // Strictement aucune donnée comptable exposée
    return {
      cardToken: card.cardToken,
      qrPayload: card.qrPayload,
      customerName: card.customerName,
      companyName: program.companyName,
      currentStamps: card.currentStamps,
      stampsRequired: program.stampsRequired,
      totalVisits: card.totalVisits,
      rewardsEarned: card.rewardsEarned,
      rewardsRedeemed: card.rewardsRedeemed,
      rewardTitle: program.rewardTitle,
      rewardDescription: program.rewardDescription,
      optedOut: card.optedOut,
    };
  }

  @Post('public/:companyId/opt-out')
  publicOptOut(
    @Param('companyId') companyIdParam: string,
    @Body() body: { phone: string }
  ) {
    const card = this.loyaltyService.handleOptOut(Number(companyIdParam), body.phone);
    return {
      success: Boolean(card),
      message: 'Désabonnement enregistré. Vous ne recevrez plus aucun message WhatsApp.',
    };
  }

  // =========================================================================
  // 2. WEBHOOK WHATSAPP META CLOUD API (VÉRIFICATION + GESTION "STOP")
  // =========================================================================
  @Get('webhooks/whatsapp')
  verifyWhatsAppWebhook(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string
  ) {
    const expected = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || 'monxy_whatsapp_verify_token_2026';
    if (mode === 'subscribe' && token === expected) {
      return challenge;
    }
    throw new HttpException('Forbidden', HttpStatus.FORBIDDEN);
  }

  @Post('webhooks/whatsapp')
  handleWhatsAppWebhook(@Body() payload: any) {
    const entries = payload?.entry || [];
    for (const entry of entries) {
      for (const change of entry?.changes || []) {
        const messages = change?.value?.messages || [];
        for (const msg of messages) {
          const text = String(msg?.text?.body || '').trim().toUpperCase();
          const from = String(msg?.from || '');
          if (text === 'STOP' || text === 'DESABONNER' || text === 'ARRET') {
            // Opt-out sur tous les tenants où ce numéro est inscrit
            const companyId = Number(change?.value?.metadata?.company_id || 1);
            this.loyaltyService.handleOptOut(companyId, `+${from.replace(/^\+/, '')}`);
          }
        }
      }
    }
    return { received: true };
  }

  // =========================================================================
  // 3. TAMPONNAGE & RÉCOMPENSE EN CAISSE POS (GÉRANT / ADMIN)
  // =========================================================================
  @Post('pos/:companyId/stamp')
  async posStamp(
    @Param('companyId') companyIdParam: string,
    @Body()
    body: {
      qrPayload?: string;
      phone?: string;
      posSaleRef?: string;
      saleAmountUsd?: number;
      operatorName?: string;
    }
  ) {
    try {
      return await this.loyaltyService.stampCard({
        companyId: Number(companyIdParam),
        qrPayload: body.qrPayload,
        rawPhone: body.phone,
        posSaleRef: body.posSaleRef,
        saleAmountUsd: body.saleAmountUsd,
        operatorName: body.operatorName,
      });
    } catch (err: any) {
      throw new BadRequestException(err.message);
    }
  }

  @Post('pos/:companyId/redeem')
  posRedeem(
    @Param('companyId') companyIdParam: string,
    @Body() body: { cardId: number; posSaleRef?: string; operatorName?: string }
  ) {
    try {
      return this.loyaltyService.redeemReward({
        companyId: Number(companyIdParam),
        cardId: body.cardId,
        posSaleRef: body.posSaleRef,
        operatorName: body.operatorName,
      });
    } catch (err: any) {
      throw new BadRequestException(err.message);
    }
  }

  // =========================================================================
  // 4. PARAMÉTRAGE ADMIN, DASHBOARD & EXPORT CSV
  // =========================================================================
  @Get('admin/:companyId/program')
  getProgram(@Param('companyId') companyIdParam: string) {
    return this.loyaltyService.getOrCreateProgram(Number(companyIdParam));
  }

  @Put('admin/:companyId/program')
  updateProgram(@Param('companyId') companyIdParam: string, @Body() patch: any) {
    return this.loyaltyService.updateProgram(Number(companyIdParam), patch);
  }

  @Get('admin/:companyId/dashboard')
  getDashboard(@Param('companyId') companyIdParam: string) {
    const companyId = Number(companyIdParam);
    const cards = this.loyaltyService.getCardsByCompany(companyId);
    const messages = this.loyaltyService.getMessagesByCompany(companyId);
    const program = this.loyaltyService.getOrCreateProgram(companyId);
    return { program, cards, messages };
  }

  @Post('admin/:companyId/run-reminders')
  runReminders(@Param('companyId') companyIdParam: string) {
    return this.loyaltyService.runDailyInactivityReminders(Number(companyIdParam));
  }

  @Get('admin/:companyId/export.csv')
  exportCsv(@Param('companyId') companyIdParam: string, @Res() res: any) {
    const companyId = Number(companyIdParam);
    const cards = this.loyaltyService.getCardsByCompany(companyId);
    const header = 'Nom;WhatsApp;Tampons;Visites;Recompenses;OptOut;DerniereVisite';
    const rows = cards.map(
      (c) =>
        `"${c.customerName}";"${c.phoneE164}";${c.currentStamps};${c.totalVisits};${c.rewardsEarned};${c.optedOut ? 'OUI' : 'NON'};"${c.lastVisitAt?.toISOString() || ''}"`
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="fidelite_pme_${companyId}.csv"`);
    return res.send('\ufeff' + [header, ...rows].join('\r\n'));
  }
}

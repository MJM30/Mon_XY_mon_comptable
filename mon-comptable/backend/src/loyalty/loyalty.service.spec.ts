import * as assert from 'assert';
import { LoyaltyService } from './loyalty.service';
import { DevWhatsAppProvider } from './whatsapp.provider';

/**
 * Suite de tests unitaires & d'intégration du module Fidélité Digitale + Relance WhatsApp :
 * 1. Tamponnage & incrément
 * 2. Protection anti-doublon (X minutes)
 * 3. Récompense disponible & remise à zéro
 * 4. Relance d'inactivité 14 jours + plafond 3 relances
 * 5. Opt-out STOP (aucun message envoyé ensuite)
 * 6. Isolation stricte multi-tenant (tenant A ne peut pas tamponner une carte du tenant B)
 */
async function runLoyaltyTests() {
  const provider = new DevWhatsAppProvider();
  const service = new LoyaltyService(provider);

  // Heure dans la fenêtre Kinshasa 08h-19h (10h00 UTC = 11h00 Kinshasa)
  const baseDate = new Date('2026-12-01T10:00:00Z');

  service.updateProgram(1, {
    companyName: 'Salon Élégance Kinshasa',
    stampsRequired: 3,
    antiDuplicateMinutes: 60,
    inactivityDays: 14,
    reminderIntervalDays: 14,
    maxConsecutiveReminders: 3,
  });

  // 1. Inscription client + normalisation E.164 + sans doublon
  const { card, isNew } = await service.enrollCustomer({
    companyId: 1,
    companyName: 'Salon Élégance Kinshasa',
    customerName: 'Chantal Mwamba',
    rawPhone: '081 555 0101',
    consentAccepted: true,
    consentIp: '197.157.210.44',
    now: baseDate,
  });
  assert.strictEqual(isNew, true);
  assert.strictEqual(card.phoneE164, '+243815550101');
  assert.strictEqual(card.consentAccepted, true);

  // Réinscription même numéro -> pas de doublon
  const dup = await service.enrollCustomer({
    companyId: 1,
    companyName: 'Salon Élégance Kinshasa',
    customerName: 'Chantal Mwamba',
    rawPhone: '+243 81 555 0101',
    consentAccepted: true,
    consentIp: '197.157.210.44',
    now: baseDate,
  });
  assert.strictEqual(dup.isNew, false);
  assert.strictEqual(service.getCardsByCompany(1).length, 1);

  // 2. Tamponnage + Anti-doublon (60 min)
  const stamp1 = await service.stampCard({
    companyId: 1,
    qrPayload: card.qrPayload,
    posSaleRef: 'POS-2026-001',
    operatorName: 'Felly Ilunga',
    now: new Date(baseDate.getTime() + 5 * 60_000),
  });
  assert.strictEqual(stamp1.card.currentStamps, 1);
  assert.strictEqual(stamp1.rewardAvailable, false);

  let antiDupTriggered = false;
  try {
    await service.stampCard({
      companyId: 1,
      qrPayload: card.qrPayload,
      now: new Date(baseDate.getTime() + 20 * 60_000), // seulement 15 min après
    });
  } catch (e: any) {
    antiDupTriggered = e.message.includes('Anti-doublon');
  }
  assert.strictEqual(antiDupTriggered, true, 'Anti-doublon doit bloquer un 2e tampon trop rapide');

  // 3. Atteindre la récompense (3/3) puis valider -> remise à 0
  await service.stampCard({
    companyId: 1,
    qrPayload: card.qrPayload,
    now: new Date(baseDate.getTime() + 120 * 60_000),
  });
  const stamp3 = await service.stampCard({
    companyId: 1,
    qrPayload: card.qrPayload,
    now: new Date(baseDate.getTime() + 240 * 60_000),
  });
  assert.strictEqual(stamp3.rewardAvailable, true);
  assert.strictEqual(stamp3.card.currentStamps, 3);

  const redeemed = service.redeemReward({
    companyId: 1,
    cardId: card.id,
    posSaleRef: 'POS-2026-004',
    operatorName: 'Felly Ilunga',
    now: new Date(baseDate.getTime() + 250 * 60_000),
  });
  assert.strictEqual(redeemed.currentStamps, 0);
  assert.strictEqual(redeemed.rewardsRedeemed, 1);

  // 4. Relance d'inactivité 14 jours + répétition toutes les 2 semaines + plafond 3 relances
  const day15 = new Date(baseDate.getTime() + 15 * 24 * 3600 * 1000);
  const r1 = await service.runDailyInactivityReminders(1, day15);
  assert.strictEqual(r1.sentCount, 1);

  const day30 = new Date(baseDate.getTime() + 30 * 24 * 3600 * 1000);
  const r2 = await service.runDailyInactivityReminders(1, day30);
  assert.strictEqual(r2.sentCount, 1);

  const day45 = new Date(baseDate.getTime() + 45 * 24 * 3600 * 1000);
  const r3 = await service.runDailyInactivityReminders(1, day45);
  assert.strictEqual(r3.sentCount, 1);

  // 4e tentative -> bloquée par le plafond de 3 relances
  const day60 = new Date(baseDate.getTime() + 60 * 24 * 3600 * 1000);
  const r4 = await service.runDailyInactivityReminders(1, day60);
  assert.strictEqual(r4.sentCount, 0, 'Plafond de 3 relances consécutives doit être respecté');

  // 5. Opt-out STOP : aucun message envoyé ensuite
  const { card: card2 } = await service.enrollCustomer({
    companyId: 1,
    companyName: 'Salon Élégance Kinshasa',
    customerName: 'Patrick Kabila',
    rawPhone: '082 111 2233',
    consentAccepted: true,
    consentIp: '197.157.210.45',
    now: baseDate,
  });
  service.handleOptOut(1, '+243821112233', baseDate);
  const optOutRun = await service.runDailyInactivityReminders(1, day15);
  assert.strictEqual(optOutRun.skippedOptOut, 1, 'Un client opt-out ne doit plus recevoir de relance');

  // 6. Isolation multi-tenant : l'entreprise 2 ne peut pas tamponner la carte de l'entreprise 1
  service.getOrCreateProgram(2, 'Restaurant Le Gourmet');
  let tenantBlocked = false;
  try {
    await service.stampCard({
      companyId: 2,
      qrPayload: card2.qrPayload,
      now: day15,
    });
  } catch (e: any) {
    tenantBlocked = e.message.includes('introuvable');
  }
  assert.strictEqual(tenantBlocked, true, 'Isolation multi-tenant stricte requise');

  console.log('✅ Tous les 6 tests Fidélité & Relance WhatsApp ont réussi !');
}

runLoyaltyTests().catch((err) => {
  console.error('❌ Échec test Fidélité :', err);
  process.exit(1);
});

import * as crypto from 'crypto';

const DEFAULT_SECRET =
  process.env.LOYALTY_QR_SECRET || 'monxy_loyalty_default_hmac_secret_change_in_prod';

/**
 * Normalise un numéro de téléphone RDC (+243 par défaut) au format strict E.164.
 * Ex: "081 555 0101" -> "+243815550101", "+243 82 440 1920" -> "+243824401920"
 */
export function normalizePhoneE164(rawPhone: string, defaultCountryCode = '+243'): string {
  const cleaned = rawPhone.replace(/[\s\-().]/g, '');
  if (!cleaned) {
    throw new Error('Numéro WhatsApp requis.');
  }

  let normalized = cleaned;
  if (normalized.startsWith('00')) {
    normalized = `+${normalized.slice(2)}`;
  } else if (normalized.startsWith('0')) {
    normalized = `${defaultCountryCode}${normalized.slice(1)}`;
  } else if (!normalized.startsWith('+')) {
    normalized = `${defaultCountryCode}${normalized}`;
  }

  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
    throw new Error('Format de numéro WhatsApp invalide (attendu : +243XXXXXXXXX).');
  }
  return normalized;
}

/**
 * Génère un token unique non devinable et sa signature HMAC-SHA256 liée au tenant (companyId).
 */
export function generateSignedLoyaltyToken(companyId: number, phoneE164: string): {
  cardToken: string;
  qrSignature: string;
} {
  const randomPart = crypto.randomBytes(12).toString('hex');
  const cardToken = `mxy_${companyId}_${randomPart}`;
  const qrSignature = signLoyaltyToken(companyId, cardToken, phoneE164);
  return { cardToken, qrSignature };
}

export function signLoyaltyToken(
  companyId: number,
  cardToken: string,
  phoneE164: string,
  secret = DEFAULT_SECRET
): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${companyId}:${cardToken}:${phoneE164}`)
    .digest('hex')
    .slice(0, 24);
}

export function verifySignedQrPayload(
  payload: string,
  expectedCompanyId: number,
  expectedPhoneE164: string,
  secret = DEFAULT_SECRET
): { valid: boolean; cardToken?: string } {
  // Format attendu : "MONXY-CARD:<companyId>:<cardToken>:<signature>"
  const parts = payload.trim().split(':');
  if (parts.length !== 4 || parts[0] !== 'MONXY-CARD') {
    return { valid: false };
  }
  const parsedCompanyId = Number(parts[1]);
  const cardToken = parts[2];
  const providedSig = parts[3];

  if (parsedCompanyId !== expectedCompanyId) {
    return { valid: false };
  }

  const expectedSig = signLoyaltyToken(expectedCompanyId, cardToken, expectedPhoneE164, secret);
  try {
    const valid = crypto.timingSafeEqual(
      Buffer.from(providedSig, 'utf8'),
      Buffer.from(expectedSig, 'utf8')
    );
    return { valid, cardToken: valid ? cardToken : undefined };
  } catch {
    return { valid: false };
  }
}

export function buildSignedQrPayload(
  companyId: number,
  cardToken: string,
  qrSignature: string
): string {
  return `MONXY-CARD:${companyId}:${cardToken}:${qrSignature}`;
}

/**
 * Anti-spam / Rate limiter léger en mémoire pour l'inscription publique.
 */
const enrollmentHits = new Map<string, number[]>();

export function checkPublicEnrollmentRateLimit(
  ipAddress: string,
  maxRequests = 8,
  windowMs = 60_000
): boolean {
  const now = Date.now();
  const prev = (enrollmentHits.get(ipAddress) || []).filter((ts) => now - ts < windowMs);
  if (prev.length >= maxRequests) {
    return false;
  }
  prev.push(now);
  enrollmentHits.set(ipAddress, prev);
  return true;
}

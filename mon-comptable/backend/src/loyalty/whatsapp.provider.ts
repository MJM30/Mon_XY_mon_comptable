export interface WhatsAppSendRequest {
  toPhoneE164: string;
  templateName: string;
  languageCode?: string;
  templateParams: string[];
  bodyPreview: string;
  idempotencyKey: string;
}

export interface WhatsAppSendResult {
  success: boolean;
  provider: string;
  providerMessageId?: string;
  error?: string;
}

export interface WhatsAppProvider {
  readonly name: string;
  sendTemplateMessage(req: WhatsAppSendRequest): Promise<WhatsAppSendResult>;
}

/**
 * Mode "dev" : journalise le message WhatsApp sans effectuer d'appel réseau externe.
 */
export class DevWhatsAppProvider implements WhatsAppProvider {
  readonly name = 'dev';

  async sendTemplateMessage(req: WhatsAppSendRequest): Promise<WhatsAppSendResult> {
    const fakeId = `dev_wamid_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    console.info(
      `[WhatsApp DEV] To=${req.toPhoneE164} | Template=${req.templateName} | Key=${req.idempotencyKey} | Preview="${req.bodyPreview}"`
    );
    return {
      success: true,
      provider: this.name,
      providerMessageId: fakeId,
    };
  }
}

/**
 * Implémentation officielle Meta WhatsApp Business Cloud API (modèles pré-approuvés).
 */
export class MetaCloudWhatsAppProvider implements WhatsAppProvider {
  readonly name = 'meta';
  private readonly apiVersion: string;
  private readonly phoneNumberId: string;
  private readonly accessToken: string;

  constructor(config?: {
    apiVersion?: string;
    phoneNumberId?: string;
    accessToken?: string;
  }) {
    this.apiVersion = config?.apiVersion || process.env.WHATSAPP_API_VERSION || 'v20.0';
    this.phoneNumberId = config?.phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '';
    this.accessToken = config?.accessToken || process.env.WHATSAPP_CLOUD_ACCESS_TOKEN || '';
  }

  async sendTemplateMessage(req: WhatsAppSendRequest): Promise<WhatsAppSendResult> {
    if (!this.phoneNumberId || !this.accessToken) {
      return {
        success: false,
        provider: this.name,
        error: 'Identifiants Meta WhatsApp Cloud API manquants (WHATSAPP_PHONE_NUMBER_ID / WHATSAPP_CLOUD_ACCESS_TOKEN).',
      };
    }

    const endpoint = `https://graph.facebook.com/${this.apiVersion}/${this.phoneNumberId}/messages`;
    const payload = {
      messaging_product: 'whatsapp',
      to: req.toPhoneE164.replace('+', ''),
      type: 'template',
      template: {
        name: req.templateName,
        language: { code: req.languageCode || 'fr' },
        components: [
          {
            type: 'body',
            parameters: req.templateParams.map((text) => ({ type: 'text', text })),
          },
        ],
      },
    };

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data: any = await res.json();
      if (!res.ok) {
        return {
          success: false,
          provider: this.name,
          error: data?.error?.message || `HTTP ${res.status}`,
        };
      }

      return {
        success: true,
        provider: this.name,
        providerMessageId: data?.messages?.[0]?.id,
      };
    } catch (err: any) {
      return {
        success: false,
        provider: this.name,
        error: err?.message || 'Erreur réseau WhatsApp Cloud API',
      };
    }
  }
}

export function createWhatsAppProviderFromEnv(): WhatsAppProvider {
  const mode = (process.env.WHATSAPP_PROVIDER || 'dev').toLowerCase();
  if (mode === 'meta') {
    return new MetaCloudWhatsAppProvider();
  }
  return new DevWhatsAppProvider();
}

/**
 * Vérifie que l'heure courante à Kinshasa (Africa/Kinshasa, UTC+1) est comprise entre 8h et 19h.
 */
export function isWithinKinshasaSendingWindow(
  now: Date = new Date(),
  startHour = Number(process.env.WHATSAPP_SEND_HOUR_START || 8),
  endHour = Number(process.env.WHATSAPP_SEND_HOUR_END || 19)
): boolean {
  // Africa/Kinshasa est en UTC+1 fixe (pas de changement d'heure)
  const kinshasaHour = (now.getUTCHours() + 1) % 24;
  return kinshasaHour >= startHour && kinshasaHour < endHour;
}

/**
 * Envoi avec 3 tentatives automatiques en cas d'échec.
 */
export async function sendWithRetries(
  provider: WhatsAppProvider,
  req: WhatsAppSendRequest,
  maxAttempts = 3
): Promise<{ result: WhatsAppSendResult; attempts: number }> {
  let attempts = 0;
  let lastResult: WhatsAppSendResult = {
    success: false,
    provider: provider.name,
    error: 'Aucune tentative effectuée',
  };

  while (attempts < maxAttempts) {
    attempts += 1;
    lastResult = await provider.sendTemplateMessage(req);
    if (lastResult.success) {
      return { result: lastResult, attempts };
    }
  }

  return { result: lastResult, attempts };
}

import crypto from 'node:crypto';
import { getHaloPesaSettings, type HaloPesaAccountSettings } from './db.ts';

export interface PaymentProviderStatus {
  selcomConfigured: boolean;
  pesapalConfigured: boolean;
  halopesaApiConfigured: boolean;
  halopesaEnabled: boolean;
  halopesaAccount: HaloPesaAccountSettings;
  automaticPaymentsEnabled: boolean;
  activeProvider: 'halopesa' | 'selcom' | 'pesapal' | null;
  statusLabel: string;
}

/**
 * Reads optional HaloPesa, Selcom, and Pesapal settings strictly on the server.
 * All gateway credentials are optional — the app runs normally even when unset.
 * Never expose private API secrets to the frontend.
 */
export function getPaymentProviderStatus(): PaymentProviderStatus {
  const halopesaAccount = getHaloPesaSettings();

  const halopesaApiConfigured = Boolean(
    process.env.HALOPESA_CLIENT_ID?.trim() &&
      process.env.HALOPESA_CLIENT_SECRET?.trim() &&
      process.env.HALOPESA_MERCHANT_CODE?.trim() &&
      process.env.HALOPESA_WEBHOOK_SECRET?.trim()
  );

  const selcomConfigured = Boolean(
    process.env.SELCOM_API_KEY?.trim() &&
      process.env.SELCOM_API_SECRET?.trim() &&
      process.env.SELCOM_VENDOR_ID?.trim()
  );

  const pesapalConfigured = Boolean(
    process.env.PESAPAL_CONSUMER_KEY?.trim() &&
      process.env.PESAPAL_CONSUMER_SECRET?.trim()
  );

  const activeProvider: 'halopesa' | 'selcom' | 'pesapal' | null = halopesaAccount.enabled
    ? 'halopesa'
    : selcomConfigured
    ? 'selcom'
    : pesapalConfigured
    ? 'pesapal'
    : null;

  const statusLabel = halopesaAccount.enabled
    ? 'HaloPesa Active (Founder Verification)'
    : 'Yanakuja hivi karibuni';

  return {
    selcomConfigured,
    pesapalConfigured,
    halopesaApiConfigured,
    halopesaEnabled: halopesaAccount.enabled,
    halopesaAccount,
    automaticPaymentsEnabled: false,
    activeProvider,
    statusLabel,
  };
}

/**
 * Constant-time HMAC-SHA256 verification for future HaloPesa Open API webhooks.
 * Always rejects when HALOPESA_WEBHOOK_SECRET is unset or signature does not match.
 */
export function verifyHaloPesaWebhookSignature(rawBody: string, providedSignature: string): boolean {
  const secret = process.env.HALOPESA_WEBHOOK_SECRET?.trim();
  if (!secret || !providedSignature) {
    return false;
  }
  const cleanSig = providedSignature.replace(/^sha256=/i, '').trim();
  if (!/^[a-fA-F0-9]{64}$/.test(cleanSig)) {
    return false;
  }
  const expected = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(cleanSig, 'hex'));
}

export interface MobileMoneyOrderInput {
  orderId: string;
  accountEmail: string;
  phoneNumber: string;
  amountTsh: number;
  creditsCount: number;
  packageLabel: string;
}

export async function prepareSelcomOrderPlaceholder(
  _input: MobileMoneyOrderInput
): Promise<{ ready: boolean; status: 'coming_soon'; message: string }> {
  const status = getPaymentProviderStatus();
  if (!status.selcomConfigured) {
    return { ready: false, status: 'coming_soon', message: 'Yanakuja hivi karibuni' };
  }
  return {
    ready: false,
    status: 'coming_soon',
    message: 'Selcom integration stub ready. Activate live webhook verification before enabling auto-credits.',
  };
}

export async function preparePesapalOrderPlaceholder(
  _input: MobileMoneyOrderInput
): Promise<{ ready: boolean; status: 'coming_soon'; message: string }> {
  const status = getPaymentProviderStatus();
  if (!status.pesapalConfigured) {
    return { ready: false, status: 'coming_soon', message: 'Yanakuja hivi karibuni' };
  }
  return {
    ready: false,
    status: 'coming_soon',
    message: 'Pesapal integration stub ready. Activate live IPN verification before enabling auto-credits.',
  };
}

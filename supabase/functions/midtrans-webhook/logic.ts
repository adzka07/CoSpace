export interface MidtransWebhookPayload {
  order_id?: string;
  status_code?: string;
  gross_amount?: string;
  signature_key?: string;
  transaction_status?: string;
  fraud_status?: string;
  payment_type?: string;
  transaction_id?: string;
}

export type MappedPaymentMethod = 'va' | 'ewallet' | 'qris' | 'kartu';

export const PLATFORM_FEE_RATE = 0.03;

export async function computeMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  serverKey: string,
): Promise<string> {
  const raw = `${orderId}${statusCode}${grossAmount}${serverKey}`;
  const data = new TextEncoder().encode(raw);
  const hashBuffer = await crypto.subtle.digest('SHA-512', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function calculateCommission(amount: number): {
  platformFee: number;
  ownerPayoutAmount: number;
} {
  const platformFee = Math.round(amount * PLATFORM_FEE_RATE);
  return {
    platformFee,
    ownerPayoutAmount: amount - platformFee,
  };
}

export function mapMidtransPaymentType(
  paymentType?: string,
  fallback: MappedPaymentMethod = 'qris',
): MappedPaymentMethod {
  if (!paymentType) return fallback;
  const pt = paymentType.toLowerCase();
  if (pt === 'qris') return 'qris';
  if (['gopay', 'shopeepay', 'dana', 'ovo', 'ewallet'].includes(pt)) {
    return 'ewallet';
  }
  if (pt === 'credit_card') return 'kartu';
  if (
    pt === 'bank_transfer' ||
    pt === 'echannel' ||
    pt === 'permata' ||
    pt.endsWith('_va')
  ) {
    return 'va';
  }
  return fallback;
}

export function classifyMidtransTransaction(
  transactionStatus?: string,
  fraudStatus?: string,
): 'success' | 'failed' | 'pending' {
  if (transactionStatus === 'settlement') return 'success';
  if (
    transactionStatus === 'capture' &&
    (!fraudStatus || fraudStatus === 'accept')
  ) {
    return 'success';
  }
  if (
    transactionStatus === 'expire' ||
    transactionStatus === 'cancel' ||
    transactionStatus === 'deny'
  ) {
    return 'failed';
  }
  return 'pending';
}

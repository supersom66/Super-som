import type { BillingCycle } from '../types/chat';

export interface CountryOption {
  code: string;
  name: string;
}

export interface RegionalPricing {
  countryCode: string;
  countryName: string;
  currency: 'PKR' | 'USD';
  monthlyAmount: number;
  yearlyAmount: number;
  regularYearlyAmount: number;
  monthlyShort: string;
  yearlyShort: string;
  monthlyLabel: string;
  yearlyLabel: string;
  monthlyAmountDisplay: string;
  yearlyAmountDisplay: string;
  regularYearlyDisplay: string;
  yearlyEffectiveMonthly: string;
  yearlySavingsLabel: string;
}

export interface CyclePricing {
  cycle: BillingCycle;
  amount: number;
  amountDisplay: string;
  shortPrice: string;
  periodLabel: string;
  fullPriceLabel: string;
}

export const COUNTRY_OPTIONS: CountryOption[] = [
  { code: 'PK', name: 'Pakistan' },
  { code: 'US', name: 'United States' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'IN', name: 'India' },
  { code: 'AE', name: 'United Arab Emirates' },
  { code: 'SA', name: 'Saudi Arabia' },
  { code: 'CA', name: 'Canada' },
  { code: 'AU', name: 'Australia' },
  { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' },
  { code: 'TR', name: 'Turkey' },
  { code: 'ID', name: 'Indonesia' },
  { code: 'BR', name: 'Brazil' },
  { code: 'BD', name: 'Bangladesh' },
  { code: 'MY', name: 'Malaysia' },
  { code: 'SG', name: 'Singapore' },
  { code: 'JP', name: 'Japan' },
  { code: 'KR', name: 'South Korea' },
  { code: 'NG', name: 'Nigeria' },
  { code: 'EG', name: 'Egypt' },
  { code: 'ZA', name: 'South Africa' },
  { code: 'PH', name: 'Philippines' },
  { code: 'IT', name: 'Italy' },
  { code: 'ES', name: 'Spain' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'MX', name: 'Mexico' },
  { code: 'QA', name: 'Qatar' },
  { code: 'KW', name: 'Kuwait' },
  { code: 'OM', name: 'Oman' },
  { code: 'NZ', name: 'New Zealand' },
  { code: 'WORLD', name: 'All Other Countries (Global)' },
];

const TIMEZONE_TO_COUNTRY: Array<[string, string]> = [
  ['Asia/Karachi', 'PK'],
  ['Asia/Kolkata', 'IN'],
  ['Asia/Calcutta', 'IN'],
  ['Asia/Dubai', 'AE'],
  ['Asia/Riyadh', 'SA'],
  ['Asia/Qatar', 'QA'],
  ['Asia/Kuwait', 'KW'],
  ['Asia/Muscat', 'OM'],
  ['Asia/Dhaka', 'BD'],
  ['Asia/Kuala_Lumpur', 'MY'],
  ['Asia/Singapore', 'SG'],
  ['Asia/Tokyo', 'JP'],
  ['Asia/Seoul', 'KR'],
  ['Asia/Manila', 'PH'],
  ['Asia/Jakarta', 'ID'],
  ['Asia/Makassar', 'ID'],
  ['Asia/Jayapura', 'ID'],
  ['Africa/Lagos', 'NG'],
  ['Africa/Cairo', 'EG'],
  ['Africa/Johannesburg', 'ZA'],
  ['Europe/London', 'GB'],
  ['Europe/Berlin', 'DE'],
  ['Europe/Paris', 'FR'],
  ['Europe/Rome', 'IT'],
  ['Europe/Madrid', 'ES'],
  ['Europe/Amsterdam', 'NL'],
  ['Europe/Istanbul', 'TR'],
  ['Asia/Istanbul', 'TR'],
  ['America/Toronto', 'CA'],
  ['America/Vancouver', 'CA'],
  ['America/Montreal', 'CA'],
  ['America/Edmonton', 'CA'],
  ['America/Mexico_City', 'MX'],
  ['America/Sao_Paulo', 'BR'],
  ['Australia/Sydney', 'AU'],
  ['Australia/Melbourne', 'AU'],
  ['Australia/Brisbane', 'AU'],
  ['Australia/Perth', 'AU'],
  ['Pacific/Auckland', 'NZ'],
  ['America/New_York', 'US'],
  ['America/Chicago', 'US'],
  ['America/Denver', 'US'],
  ['America/Los_Angeles', 'US'],
  ['America/Phoenix', 'US'],
];

const COUNTRY_NAME_MAP = new Map(COUNTRY_OPTIONS.map((c) => [c.code, c.name]));

export function normalizeCountryCode(raw?: string | null): string {
  if (!raw) return 'WORLD';
  const code = raw.trim().toUpperCase();
  if (!code || code === 'XX' || code === 'T1') return 'WORLD';
  return COUNTRY_NAME_MAP.has(code) ? code : code.length === 2 ? code : 'WORLD';
}

export function getCountryDisplayName(code: string): string {
  const normalized = normalizeCountryCode(code);
  const known = COUNTRY_NAME_MAP.get(normalized);
  if (known) return known;
  try {
    if (normalized !== 'WORLD' && typeof Intl.DisplayNames === 'function') {
      const display = new Intl.DisplayNames(['en'], { type: 'region' }).of(normalized);
      if (display) return display;
    }
  } catch {
    // Fallback below
  }
  return 'Global';
}

export function getPricingForCountry(countryCode: string): RegionalPricing {
  const code = normalizeCountryCode(countryCode);
  const countryName = getCountryDisplayName(code);

  if (code === 'PK') {
    return {
      countryCode: 'PK',
      countryName: 'Pakistan',
      currency: 'PKR',
      monthlyAmount: 500,
      yearlyAmount: 5000,
      regularYearlyAmount: 6000,
      monthlyShort: '500 PKR/mo',
      yearlyShort: '5000 PKR/yr',
      monthlyLabel: '500 PKR/month',
      yearlyLabel: '5000 PKR/year',
      monthlyAmountDisplay: '500 PKR',
      yearlyAmountDisplay: '5000 PKR',
      regularYearlyDisplay: '6000 PKR',
      yearlyEffectiveMonthly: '417 PKR/mo',
      yearlySavingsLabel: 'Save 1000 PKR · 2 months free',
    };
  }

  return {
    countryCode: code,
    countryName,
    currency: 'USD',
    monthlyAmount: 5,
    yearlyAmount: 50,
    regularYearlyAmount: 60,
    monthlyShort: '$5/mo',
    yearlyShort: '$50/yr',
    monthlyLabel: '$5/month',
    yearlyLabel: '$50/year',
    monthlyAmountDisplay: '$5',
    yearlyAmountDisplay: '$50',
    regularYearlyDisplay: '$60',
    yearlyEffectiveMonthly: '$4.17/mo',
    yearlySavingsLabel: 'Save $10 · 2 months free',
  };
}

export function getCyclePricing(
  pricing: RegionalPricing,
  cycle: BillingCycle
): CyclePricing {
  if (cycle === 'yearly') {
    return {
      cycle: 'yearly',
      amount: pricing.yearlyAmount,
      amountDisplay: pricing.yearlyAmountDisplay,
      shortPrice: pricing.yearlyShort,
      periodLabel: '/year',
      fullPriceLabel: pricing.yearlyLabel,
    };
  }
  return {
    cycle: 'monthly',
    amount: pricing.monthlyAmount,
    amountDisplay: pricing.monthlyAmountDisplay,
    shortPrice: pricing.monthlyShort,
    periodLabel: '/month',
    fullPriceLabel: pricing.monthlyLabel,
  };
}

export function detectBrowserCountryCode(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    for (const [tzPrefix, code] of TIMEZONE_TO_COUNTRY) {
      if (tz === tzPrefix) {
        return code;
      }
    }
    const langs =
      Array.isArray(navigator.languages) && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language];

    for (const lang of langs) {
      if (!lang) continue;
      const lower = lang.toLowerCase();
      if (lower.endsWith('-pk') || lower === 'ur' || lower.startsWith('ur-')) {
        return 'PK';
      }
      const parts = lang.split(/[-_]/);
      if (parts.length >= 2 && parts[1].length === 2) {
        return parts[1].toUpperCase();
      }
    }
  } catch {
    // Ignore browser detection errors
  }
  return 'WORLD';
}

export async function resolveServerCountryCode(): Promise<string | null> {
  try {
    const res = await fetch('/api/geo');
    if (!res.ok) return null;
    const data = (await res.json()) as { countryCode?: string; detected?: boolean };
    if (data.detected && data.countryCode) {
      return normalizeCountryCode(data.countryCode);
    }
    return null;
  } catch {
    return null;
  }
}

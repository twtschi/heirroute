export interface WarningItem {
  code: string;
  severity: 'info' | 'warning' | 'red';
  law: string;
  message: string;
}

export interface TaxYearResolution {
  adYear: number;
  effectiveRuleYear: number;
  rules: Record<string, unknown>;
}

export function requireInt(value: number | bigint, fieldName?: string): number;
export function requireNonNegInt(value: number | bigint, fieldName?: string): number;
export function mulDivRound(amount: number | bigint, numerator: number | bigint, denominator: number | bigint): number;
export function percentOf(amount: number, pct: number): number;
export function perMilleOf(amount: number, perMille: number): number;
export function divFloor(amount: number, denominator: number): number;
export function formatTwd(amount: number): string;

export function resolveTaxYear(yearOrDate?: number | string): TaxYearResolution;
export function lookupCpiPerMille(acquiredDateOrYear: string | number): {
  perMille: number;
  matchedKey: string;
  exactMonthly: boolean;
};

export function calculateGiftTax(input: Record<string, unknown>): Record<string, unknown>;
export function calculateEstateTax(input: Record<string, unknown>): Record<string, unknown>;
export function evaluateForcedHeirship(input: Record<string, unknown>): Record<string, unknown>;
export function calculateLvit(input: Record<string, unknown>): Record<string, unknown>;
export function calculateFutureResaleTax(input: Record<string, unknown>): Record<string, unknown>;
export function calculatePropertyTransfer(input: Record<string, unknown>): Record<string, unknown>;
export function evaluateInsurancePolicies(input: Record<string, unknown>): Record<string, unknown>;
export function evaluateIncomeDividendAndOverseasTax(input?: Record<string, unknown>): Record<string, unknown>;

export const TAX_RULES: Record<string, unknown>;
export const CPI_TABLE: Record<string, unknown>;

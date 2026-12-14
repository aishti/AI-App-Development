import { Rate, Task, User, Project, CurrencyMode } from '../types';

export const DEFAULT_EXCHANGE_RATE_BDT_PER_USD = 120;

export type RateSource =
  | 'project_resource'
  | 'project_designation'
  | 'project_general'
  | 'default_designation'
  | 'default_standard'
  | 'fallback';

export interface EffectiveRateResult {
  amountPerHour: number;
  rateId?: string;
  isProjectSpecific: boolean;
  source: RateSource;
  designation?: string;
}

/**
 * Finds the effective rate (in BDT/hr) for a given date, project, and user designation.
 *
 * Precedence / Hierarchy:
 * 1. Project Resource assigned rate: If user is assigned to project resources with custom ratePerHour > 0
 * 2. Project Designation rate: Project-specific rate for user's designation effective on or before taskDate
 * 3. Project General rate: Project-specific general rate effective on or before taskDate
 * 4. Default Designation rate: Team standard rate for user's designation effective on or before taskDate
 * 5. Default Standard rate: Team standard default rate effective on or before taskDate
 * 6. Fallback: Any default rate or 1500 BDT/hr
 */
export function getEffectiveRate(
  taskDate: string,
  projectId?: string | null,
  rates: Rate[] = [],
  userDesignation?: string,
  userId?: string,
  project?: Project
): EffectiveRateResult {
  // 1. Check Project Resource custom per-hour cost
  if (project && userId && project.resources && project.resources.length > 0) {
    const resource = project.resources.find(r => r.userId === userId);
    if (resource && resource.ratePerHour !== undefined && resource.ratePerHour !== null && resource.ratePerHour > 0) {
      return {
        amountPerHour: resource.ratePerHour,
        isProjectSpecific: true,
        source: 'project_resource',
        designation: resource.designation || userDesignation
      };
    }
  }

  // 2. Project-specific rate for user's designation
  if (projectId && userDesignation && rates.length > 0) {
    const projectDesignationRates = rates
      .filter(
        r =>
          r.scope === projectId &&
          r.designation &&
          r.designation.toLowerCase() === userDesignation.toLowerCase() &&
          r.effectiveFrom <= taskDate
      )
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));

    if (projectDesignationRates.length > 0) {
      return {
        amountPerHour: projectDesignationRates[0].amountPerHour,
        rateId: projectDesignationRates[0].id,
        isProjectSpecific: true,
        source: 'project_designation',
        designation: userDesignation
      };
    }
  }

  // 3. Project-specific general rate
  if (projectId && rates.length > 0) {
    const projectGeneralRates = rates
      .filter(
        r =>
          r.scope === projectId &&
          (!r.designation || r.designation === 'all') &&
          r.effectiveFrom <= taskDate
      )
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));

    if (projectGeneralRates.length > 0) {
      return {
        amountPerHour: projectGeneralRates[0].amountPerHour,
        rateId: projectGeneralRates[0].id,
        isProjectSpecific: true,
        source: 'project_general'
      };
    }
  }

  // 4. Team default rate for user's designation
  if (userDesignation && rates.length > 0) {
    const defaultDesignationRates = rates
      .filter(
        r =>
          r.scope === 'default' &&
          r.designation &&
          r.designation.toLowerCase() === userDesignation.toLowerCase() &&
          r.effectiveFrom <= taskDate
      )
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));

    if (defaultDesignationRates.length > 0) {
      return {
        amountPerHour: defaultDesignationRates[0].amountPerHour,
        rateId: defaultDesignationRates[0].id,
        isProjectSpecific: false,
        source: 'default_designation',
        designation: userDesignation
      };
    }
  }

  // 5. Team default standard rate (all designations)
  if (rates.length > 0) {
    const defaultStandardRates = rates
      .filter(
        r =>
          r.scope === 'default' &&
          (!r.designation || r.designation === 'all') &&
          r.effectiveFrom <= taskDate
      )
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));

    if (defaultStandardRates.length > 0) {
      return {
        amountPerHour: defaultStandardRates[0].amountPerHour,
        rateId: defaultStandardRates[0].id,
        isProjectSpecific: false,
        source: 'default_standard'
      };
    }

    // Any default rate if effective date predates all entries
    const anyDefault = rates.find(r => r.scope === 'default');
    if (anyDefault) {
      return {
        amountPerHour: anyDefault.amountPerHour,
        rateId: anyDefault.id,
        isProjectSpecific: false,
        source: 'fallback'
      };
    }
  }

  return { amountPerHour: 1500, isProjectSpecific: false, source: 'fallback' };
}

/**
 * Calculates financial charge for a task:
 * Billable hours (durationMinutes / 60) * effective rate (BDT)
 */
export function calculateTaskCharge(
  task: Task,
  rates: Rate[],
  users?: User[],
  projects?: Project[]
): number {
  if (!task.billable || task.durationMinutes <= 0) return 0;
  const user = users?.find(u => u.id === task.userId);
  const project = projects?.find(p => p.id === task.projectId);
  const { amountPerHour } = getEffectiveRate(
    task.date,
    task.projectId,
    rates,
    user?.designation,
    task.userId,
    project
  );
  const hours = task.durationMinutes / 60;
  return hours * amountPerHour;
}

/**
 * Currency conversion helpers
 */
export function convertBDTtoUSD(
  amountBDT: number,
  bdtPerUsd: number = DEFAULT_EXCHANGE_RATE_BDT_PER_USD
): number {
  if (isNaN(amountBDT) || amountBDT === 0) return 0;
  const rate = bdtPerUsd > 0 ? bdtPerUsd : DEFAULT_EXCHANGE_RATE_BDT_PER_USD;
  return amountBDT / rate;
}

export function convertUSDtoBDT(
  amountUSD: number,
  bdtPerUsd: number = DEFAULT_EXCHANGE_RATE_BDT_PER_USD
): number {
  if (isNaN(amountUSD) || amountUSD === 0) return 0;
  const rate = bdtPerUsd > 0 ? bdtPerUsd : DEFAULT_EXCHANGE_RATE_BDT_PER_USD;
  return amountUSD * rate;
}

/**
 * Format currency in chosen mode (BDT '৳' or USD '$')
 */
export function formatCurrency(
  amountBDT: number,
  currency: CurrencyMode = 'BDT',
  bdtPerUsd: number = DEFAULT_EXCHANGE_RATE_BDT_PER_USD
): string {
  if (isNaN(amountBDT)) {
    return currency === 'USD' ? '$0.00' : '৳0.00';
  }

  if (currency === 'USD') {
    const usd = convertBDTtoUSD(amountBDT, bdtPerUsd);
    return '$' + usd.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  return '৳' + amountBDT.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

/**
 * Format rate amount per hour with currency symbol
 * e.g. "৳2,400/hr" or "$20.00/hr"
 */
export function formatRateWithCurrency(
  rateBDT: number,
  currency: CurrencyMode = 'BDT',
  bdtPerUsd: number = DEFAULT_EXCHANGE_RATE_BDT_PER_USD
): string {
  return `${formatCurrency(rateBDT, currency, bdtPerUsd)}/hr`;
}

/**
 * Backwards-compatible BDT formatter
 */
export function formatCurrencyBDT(amount: number): string {
  return formatCurrency(amount, 'BDT');
}

/**
 * Direct USD amount formatter
 */
export function formatCurrencyUSD(amountUSD: number): string {
  if (isNaN(amountUSD)) return '$0.00';
  return '$' + amountUSD.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

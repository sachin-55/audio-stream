import { SHARE_TOLERANCE } from '@/constants/index.js';
import { db } from '@/database/index.js';
import { billComputationsTable, type BillComputationType } from '@/modelSchema/billComputations.js';
import { billReadingsTable, type BillReadingType } from '@/modelSchema/billReadings.js';
import { billsTable, type BillType } from '@/modelSchema/bills.js';
import type {
  BillCalculationResult,
  CalculatedMeter,
  EnergySlabsBreakdown,
  ITariffSlab,
  MeterReadingEvaluation,
  MeterShareStatus,
  SlabBreakdownRow,
  SnapshotMeterType,
  SnapshotSettingsType,
  SnapshotTenantType,
  StoredBillComputationData,
  TariffChargesSummary,
  TenantCalculation,
  TenantMeterLine,
} from '@/types/index.js';
import { ForbiddenError, HTTP404Error } from '@/utils/error.js';
import { roundMoney, toNumber } from '@/utils/index.js';
import { and, eq } from 'drizzle-orm';

/**
 * Normalizes slab definitions (numeric rates) and sorts them ascending,
 * placing the unbounded (`null`) final slab last.
 */
export const normalizeSlabs = (
  slabs: ReadonlyArray<Pick<ITariffSlab, 'upto'> & { rate: number | string }>,
): ITariffSlab[] => {
  return slabs
    .map((slab) => ({
      upto: slab.upto === null || slab.upto === undefined ? null : toNumber(slab.upto),
      rate: toNumber(slab.rate),
    }))
    .sort((a, b) => (a.upto ?? Infinity) - (b.upto ?? Infinity));
};

/**
 * Computes progressive energy tariff charges across sorted slab brackets.
 */
export const calculateSlabs = (
  units: number,
  slabs: ReadonlyArray<Pick<ITariffSlab, 'upto'> & { rate: number | string }>,
): EnergySlabsBreakdown => {
  const rows: SlabBreakdownRow[] = [];
  let total = 0;
  let remaining = Math.max(0, toNumber(units));
  let slabStart = 0;

  for (const slab of normalizeSlabs(slabs)) {
    if (remaining <= 0) break;

    const slabSize = slab.upto === null ? Infinity : Math.max(0, slab.upto - slabStart);
    const slabUnits = Math.min(remaining, slabSize);

    if (slabUnits > 0) {
      const amount = roundMoney(slabUnits * slab.rate, 2);
      const label =
        slab.upto === null ? `Above ${slabStart}` : `${slabStart + 1}–${slabStart + slabUnits}`;

      rows.push({
        label,
        units: slabUnits,
        rate: slab.rate,
        amount,
      });

      total += amount;
    }

    remaining -= slabUnits;
    if (slab.upto !== null && slab.upto > slabStart) {
      slabStart = slab.upto;
    }
  }

  return {
    rows,
    total: roundMoney(total, 2),
  };
};

/**
 * Computes NEA energy slabs, service charge, VAT (excluding VAT-free units), and total bill amount.
 */
export const calculateTariffCharges = (
  mainUnits: number,
  settings: SnapshotSettingsType,
  rawArrears: BillType['arrears'] | number = 0,
): TariffChargesSummary => {
  const safeMainUnits = Math.max(0, toNumber(mainUnits));
  const energySlabs = calculateSlabs(safeMainUnits, settings.slabs);
  const serviceCharge = roundMoney(toNumber(settings.serviceCharge), 2);
  const currentAmount = roundMoney(energySlabs.total + serviceCharge, 2);

  const vatFreeUnits = Math.max(0, toNumber(settings.vatFreeUnits));
  const vatFreeAmount = calculateSlabs(Math.min(vatFreeUnits, safeMainUnits), settings.slabs).total;

  const vatPercentage = Math.max(0, toNumber(settings.vatPercentage));
  const taxableAmount = Math.max(currentAmount - vatFreeAmount, 0);
  const vat = roundMoney((taxableAmount * vatPercentage) / 100, 2);

  const arrears = roundMoney(toNumber(rawArrears), 2);
  const billAmount = roundMoney(currentAmount + vat + arrears, 2);

  return {
    energySlabs,
    serviceCharge,
    currentAmount,
    vatFreeUnits,
    vatFreeAmount,
    vatPercentage,
    vat,
    arrears,
    billAmount,
  };
};

/**
 * Validates a stored bill reading and computes consumed units (including meter reset units).
 */
export const evaluateMeterReading = (reading?: BillReadingType): MeterReadingEvaluation => {
  if (!reading) {
    return { valid: true, previous: 0, present: 0, units: 0, isMeterReset: false, resetUnits: 0 };
  }

  const previous = toNumber(reading.previous);
  const present = toNumber(reading.present);
  const isMeterReset = Boolean(reading.isMeterReset);

  if (!Number.isInteger(previous) || !Number.isInteger(present) || previous < 0 || present < 0) {
    return {
      valid: false,
      previous,
      present,
      units: 0,
      isMeterReset,
      error: 'Readings must be non-negative integers',
    };
  }

  if (present < previous) {
    return {
      valid: false,
      previous,
      present,
      units: 0,
      isMeterReset,
      error: 'Present reading is lower than previous',
    };
  }

  if (isMeterReset) {
    const newMeterUnits =
      reading.resetUnits !== undefined && reading.resetUnits !== null
        ? toNumber(reading.resetUnits)
        : 0;

    if (!Number.isInteger(newMeterUnits) || newMeterUnits < 0) {
      return {
        valid: false,
        previous,
        present,
        units: 0,
        isMeterReset,
        error: 'Reset units must be a non-negative integer',
      };
    }
    const oldMeterUnits = present - previous;
    const consumedUnits = oldMeterUnits > 0 ? oldMeterUnits + newMeterUnits : newMeterUnits;
    return {
      valid: true,
      previous,
      present,
      units: consumedUnits,
      isMeterReset,
      resetUnits: newMeterUnits,
    };
  }

  return {
    valid: true,
    previous,
    present,
    units: present - previous,
    isMeterReset,
    resetUnits: 0,
  };
};

/**
 * Validates that every tenant-paid meter has 100% of its shares allocated across tenants.
 */
export const validateMeterShares = (
  meters: SnapshotMeterType[],
  tenants: SnapshotTenantType[],
): Record<number, MeterShareStatus> => {
  const result: Record<number, MeterShareStatus> = {};

  for (const meter of meters) {
    if (meter.ownerPays) {
      result[meter.id] = {
        meterId: meter.id,
        assigned: 0,
        holdersCount: 0,
        flagged: false,
      };
      continue;
    }

    let holdersCount = 0;
    let assignedSum = 0;

    for (const tenant of tenants) {
      if (!Object.prototype.hasOwnProperty.call(tenant.shares, meter.id)) continue;
      const share = toNumber(tenant.shares[meter.id]);
      if (share > 0) {
        holdersCount += 1;
        assignedSum += share;
      }
    }

    const assigned = roundMoney(assignedSum, 2);
    const isExact = Math.abs(assigned - 100) <= SHARE_TOLERANCE;

    let flagMessage: string | undefined;
    if (!isExact) {
      flagMessage =
        assigned === 0 ? 'Not assigned to any tenant yet' : `${assigned}% assigned – must be 100%`;
    }

    result[meter.id] = {
      meterId: meter.id,
      assigned,
      holdersCount,
      flagged: !isExact,
      ...(flagMessage !== undefined && { flagMessage }),
    };
  }

  return result;
};

/**
 * Evaluates all sub-meters, combining stored reading units and share allocation status.
 */
export const calculateMetersSummary = (
  meters: SnapshotMeterType[],
  readings: BillReadingType[],
  shareStatuses: Record<number, MeterShareStatus>,
): { meters: CalculatedMeter[]; metersTotalUnits: number } => {
  const readingByMeterId = new Map<number, BillReadingType>();
  for (const reading of readings) {
    if (!reading.isMain) {
      readingByMeterId.set(reading.meterId, reading);
    }
  }

  let metersTotalUnits = 0;

  const calculatedMeters: CalculatedMeter[] = meters.map((meter) => {
    const readingEval = evaluateMeterReading(readingByMeterId.get(meter.id));
    const shareStatus = shareStatuses[meter.id];
    metersTotalUnits += readingEval.units;

    return {
      ...meter,
      previous: readingEval.previous,
      present: readingEval.present,
      units: readingEval.units,

      assigned: shareStatus?.assigned ?? 0,
      holdersCount: shareStatus?.holdersCount ?? 0,
      flagged: shareStatus?.flagged ?? false,
      ...(shareStatus?.flagMessage !== undefined && { flagMessage: shareStatus.flagMessage }),
      isMeterReset: readingEval.isMeterReset,
      resetUnits: readingEval?.resetUnits ?? 0,
      readingValid: readingEval.valid,
      ...(readingEval.error !== undefined && { readingError: readingEval.error }),
    };
  });

  return {
    meters: calculatedMeters,
    metersTotalUnits: roundMoney(metersTotalUnits, 2),
  };
};

/**
 * Resolves total billable NEA main units based on billing mode (`main` vs `meters`).
 */
export const resolveMainUnits = (
  mode: BillType['mode'],
  metersTotalUnits: number,
  mainReading?: BillReadingType,
): { mainUnits: number; mainReadingEvaluation?: MeterReadingEvaluation } => {
  if (mode === 'main' && mainReading !== undefined) {
    const evaluation = evaluateMeterReading(mainReading);
    return {
      mainUnits: evaluation.units,
      mainReadingEvaluation: evaluation,
    };
  }

  return {
    mainUnits: metersTotalUnits,
  };
};

/**
 * Splits energy cost (at configured `ratePerUnit`) and proportional VAT across tenants.
 */
export const calculateTenantsBreakdown = (
  meters: CalculatedMeter[],
  tenants: SnapshotTenantType[],
  ratePerUnit: number,
  vat: number,
): {
  tenants: TenantCalculation[];
  billedUnits: number;
  vatPerUnit: number;
  collected: number;
} => {
  const tenantDrafts = tenants.map((tenant) => {
    const lines: TenantMeterLine[] = [];

    for (const meter of meters) {
      if (meter.ownerPays) continue;
      if (!Object.prototype.hasOwnProperty.call(tenant.shares, meter.id)) continue;

      const sharePercentage = toNumber(tenant.shares[meter.id]);
      if (sharePercentage <= 0) continue;

      const shareUnits = (meter.units * sharePercentage) / 100;
      lines.push({
        meterId: meter.id,
        meterName: meter.name,
        previous: meter.previous,
        present: meter.present,
        meterUnits: meter.units,
        sharePercentage,
        shareUnits,
        resetUnits: meter.resetUnits ?? 0,
      });
    }

    const units = lines.reduce((sum, line) => sum + line.shareUnits, 0);

    return {
      tenantId: tenant.id,
      name: tenant.name,
      ...(tenant.avatar !== undefined && { avatar: tenant.avatar }),
      lines,
      units,
    };
  });

  const billedUnits = tenantDrafts.reduce((sum, t) => sum + t.units, 0);
  const vatPerUnit = billedUnits > 0 ? vat / billedUnits : 0;

  const calculatedTenants: TenantCalculation[] = tenantDrafts.map((tenant) => {
    const energyCost = roundMoney(tenant.units * ratePerUnit, 2);
    const vatShare = roundMoney(tenant.units * vatPerUnit, 2);
    const total = roundMoney(energyCost + vatShare, 2);
    const payable = Math.round(total);

    return {
      ...tenant,
      units: roundMoney(tenant.units, 4),
      energyCost,
      vatShare,
      total,
      payable,
    };
  });

  const collected = calculatedTenants.reduce((sum, tenant) => sum + tenant.payable, 0);

  return {
    tenants: calculatedTenants,
    billedUnits: roundMoney(billedUnits, 4),
    vatPerUnit: roundMoney(vatPerUnit, 6),
    collected,
  };
};

/**
 * Pure entry point that computes the full NEA tariff and tenant split breakdown
 * directly from backend `BillType` and `BillReadingType[]`.
 */
export const calculateBill = (data: StoredBillComputationData): BillCalculationResult => {
  const { bill, billReadings } = data;
  const { id: billId, profileId, month, year, mode, status, snapshot, arrears } = bill;
  const { meters, settings, tenants } = snapshot;

  const mainReading = billReadings.find((r) => r.isMain);
  const subMeterReadings = billReadings.filter((r) => !r.isMain);
  const subMeterIdsWithReading = new Set(subMeterReadings.map((r) => r.meterId));

  // Exclude a dedicated main-meter row from sub-meter aggregation if it only has an `isMain` reading
  const subMeters = meters.filter(
    (meter) => !(mainReading?.meterId === meter.id && !subMeterIdsWithReading.has(meter.id)),
  );

  // check for 100% assignment of the meters and tenants
  const shareStatuses = validateMeterShares(subMeters, tenants);

  const { meters: calculatedMeters, metersTotalUnits } = calculateMetersSummary(
    subMeters,
    subMeterReadings,
    shareStatuses,
  );

  const { mainUnits, mainReadingEvaluation } = resolveMainUnits(
    mode,
    metersTotalUnits,
    mainReading,
  );

  const tariffSummary = calculateTariffCharges(mainUnits, settings, arrears);
  const ratePerUnit = toNumber(settings.ratePerUnit);

  const tenantSummary = calculateTenantsBreakdown(
    calculatedMeters,
    tenants,
    ratePerUnit,
    tariffSummary.vat,
  );

  const flaggedMetersCount = calculatedMeters.filter((m) => m.flagged).length;
  const invalidReadingsCount = calculatedMeters.filter((m) => !m.readingValid).length;
  const difference = roundMoney(tenantSummary.collected - tariffSummary.billAmount, 2);
  const unbilledUnits = roundMoney(mainUnits - tenantSummary.billedUnits, 4);

  return {
    billId,
    profileId,
    month,
    year,
    mode,
    status,
    mainUnits,
    ...(mainReadingEvaluation !== undefined && { mainReadingEvaluation }),
    meters: calculatedMeters,
    metersTotalUnits,
    ...tariffSummary,
    ratePerUnit,
    ...tenantSummary,
    difference,
    unbilledUnits,
    hasFlags: flaggedMetersCount > 0,
    flaggedMetersCount,
    hasInvalidReadings:
      invalidReadingsCount > 0 ||
      (mainReadingEvaluation !== undefined && !mainReadingEvaluation.valid),
    invalidReadingsCount,
  };
};

/**
 * Fetches stored bill snapshot and bill readings from the database by `billId`.
 */
export const fetchBillComputationData = async (
  billId: number,
  profileId?: number,
): Promise<StoredBillComputationData> => {
  const [bill] = await db.select().from(billsTable).where(eq(billsTable.id, billId));

  if (!bill) {
    throw new HTTP404Error(`Bill with id ${billId} not found`);
  }

  if (profileId !== undefined && bill.profileId !== profileId) {
    throw new ForbiddenError('You are not authorized to access this bill');
  }

  const billReadings = await db
    .select()
    .from(billReadingsTable)
    .where(eq(billReadingsTable.billId, bill.id));

  return {
    bill,
    billReadings,
  };
};

/**
 * Persists a computed bill result keyed uniquely by `(billId, year, month)`.
 */
export const saveBillComputation = async (
  result: BillCalculationResult,
): Promise<BillComputationType> => {
  const calculatedAt = new Date();

  const [saved] = await db
    .insert(billComputationsTable)
    .values({
      billId: result.billId,
      profileId: result.profileId,
      month: result.month,
      year: result.year,
      mainUnits: result.mainUnits,
      metersTotalUnits: result.metersTotalUnits,
      billedUnits: result.billedUnits,
      unbilledUnits: result.unbilledUnits,
      billAmount: result.billAmount,
      collected: result.collected,
      difference: result.difference,
      hasFlags: result.hasFlags,
      hasInvalidReadings: result.hasInvalidReadings,
      result,
      calculatedAt,
    })
    .onConflictDoUpdate({
      target: [
        billComputationsTable.billId,
        billComputationsTable.year,
        billComputationsTable.month,
      ],
      set: {
        profileId: result.profileId,
        mainUnits: result.mainUnits,
        metersTotalUnits: result.metersTotalUnits,
        billedUnits: result.billedUnits,
        unbilledUnits: result.unbilledUnits,
        billAmount: result.billAmount,
        collected: result.collected,
        difference: result.difference,
        hasFlags: result.hasFlags,
        hasInvalidReadings: result.hasInvalidReadings,
        result,
        calculatedAt,
      },
    })
    .returning();

  if (!saved) {
    throw new Error(`Failed to persist bill computation for bill ${result.billId}`);
  }

  return saved;
};

/**
 * Queries the stored computation table for a single `(profileId, year, month)` entry.
 */
export const getSavedBillComputation = async (
  billId: number,
  year: number,
  month: number,
  profileId?: number,
): Promise<BillComputationType | null> => {
  const [entry] = await db
    .select()
    .from(billComputationsTable)
    .where(
      and(
        eq(billComputationsTable.billId, billId),
        eq(billComputationsTable.year, year),
        eq(billComputationsTable.month, month),
      ),
    );

  if (!entry) {
    await calculateBillById(billId, profileId);
    return getSavedBillComputation(billId, year, month);
  }

  return entry ?? null;
};

/**
 * Fetches stored bill snapshot and readings for `billId`, computes the bill breakdown,
 * and persists the result in `bill_computations` uniqued by `(bill_id, year, month)`.
 */
export const calculateBillById = async (
  billId: number,
  profileId?: number,
): Promise<BillCalculationResult> => {
  const storedData = await fetchBillComputationData(billId, profileId);
  const result = calculateBill(storedData);
  await saveBillComputation(result);
  return result;
};

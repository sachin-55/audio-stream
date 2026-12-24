import { db } from '@/database/index.js';
import { billReadingsTable, type BillReadingInsertType } from '@/modelSchema/billReadings.js';
import { metersTable } from '@/modelSchema/meters.js';
import { settingsTable } from '@/modelSchema/settings.js';
import { slabsTable } from '@/modelSchema/slabs.js';
import { tariffsTable } from '@/modelSchema/tariffs.js';
import { tenantMetersTable } from '@/modelSchema/tenantMeters.js';
import { tenantsTable } from '@/modelSchema/tenants.js';
import type { ISnapshot } from '@/types/bills.types.js';
import { APIError } from '@/utils/error.js';
import { asc, eq } from 'drizzle-orm';
import { bulkSaveReadings } from './reading.services.js';
import { getMainMeter } from './meters.services.js';

export const getSnapshots = async (profileId: number): Promise<ISnapshot> => {
  // 1. Run all independent profile-scoped queries concurrently in ONE wave
  const [[settingWithTariff], meters, tenants, tenantShares] = await Promise.all([
    // Join settings + tariffs in 1 query instead of 2 sequential queries
    db
      .select({
        settingId: settingsTable.id,
        ratePerUnit: settingsTable.ratePerUnit,
        profileId: settingsTable.profileId,
        tariffId: tariffsTable.id,
        serviceCharge: tariffsTable.serviceCharge,
        vatFreeUnits: tariffsTable.vatFreeUnits,
        vatPercentage: tariffsTable.vatPercentage,
      })
      .from(settingsTable)
      .leftJoin(tariffsTable, eq(tariffsTable.settingId, settingsTable.id))
      .where(eq(settingsTable.profileId, profileId)),

    db
      .select({
        id: metersTable.id,
        meterNo: metersTable.meterNo,
        name: metersTable.name,
        ownerPays: metersTable.ownerPays,
        isMain: metersTable.isMain,
      })
      .from(metersTable)
      .where(eq(metersTable.profileId, profileId)),

    db
      .select({
        id: tenantsTable.id,
        name: tenantsTable.name,
        avatar: tenantsTable.avatar,
      })
      .from(tenantsTable)
      .where(eq(tenantsTable.profileId, profileId)),

    db
      .select({
        meterId: tenantMetersTable.meterId,
        tenantId: tenantMetersTable.tenantId,
        sharePercentage: tenantMetersTable.sharePercentage,
      })
      .from(tenantMetersTable)
      .where(eq(tenantMetersTable.profileId, profileId)),
  ]);

  if (!settingWithTariff?.settingId) {
    throw new APIError('Setting Failed', 'Failed to get settings snapshot for bill');
  }

  if (!settingWithTariff.tariffId) {
    throw new APIError('Tariffs Failed', 'Failed to get tariff snapshot for bill');
  }

  // 2. Fetch sorted slabs for the resolved tariffId
  const slabs = await db
    .select({
      rate: slabsTable.rate,
      upto: slabsTable.upto,
      tariffId: slabsTable.tariffId,
    })
    .from(slabsTable)
    .where(eq(slabsTable.tariffId, settingWithTariff.tariffId))
    .orderBy(asc(slabsTable.upto));

  // 3. Group tenant shares in a single O(N) pass instead of nested .filter().reduce()
  const sharesByTenantId = new Map<number, Record<number, number>>();
  for (const share of tenantShares) {
    let tenantMap = sharesByTenantId.get(share.tenantId);
    if (!tenantMap) {
      tenantMap = {};
      sharesByTenantId.set(share.tenantId, tenantMap);
    }
    tenantMap[share.meterId] = Number(share.sharePercentage);
  }

  return {
    settings: {
      ratePerUnit: settingWithTariff.ratePerUnit,
      slabs,
      serviceCharge: settingWithTariff.serviceCharge!,
      vatFreeUnits: settingWithTariff.vatFreeUnits!,
      vatPercentage: settingWithTariff.vatPercentage!,
      profileId,
      settingId: settingWithTariff.settingId,
    },
    meters,
    tenants: tenants.map((t) => ({
      ...t,
      shares: sharesByTenantId.get(t.id) ?? {},
    })),
  };
};

export const bulkSaveBillReadings = async (
  billId: number,
  profileId: number,
  month: number,
  year: number,
  billReadings: {
    meterId: number;
    previous: number;
    present: number;
    isMain?: boolean | undefined;
    isMeterReset?: boolean | undefined;
    resetUnits?: number | null | undefined;
  }[],
  options: { syncLatestReadings?: boolean } = { syncLatestReadings: true },
) => {
  const mainMeter = await getMainMeter(profileId);
  const mainMeterId = mainMeter?.id;

  const bulkWriteObject = billReadings.map<BillReadingInsertType>((br) => ({
    billId,
    meterId: br.isMain ? mainMeterId || br.meterId : br.meterId,
    present: br.present,
    previous: br.previous,
    isMain: br.isMain ?? false,
    isMeterReset: br.isMeterReset ?? false,
    resetUnits: br.resetUnits ?? null,
  }));

  const readings = await db.transaction(async (tx) => {
    await tx.delete(billReadingsTable).where(eq(billReadingsTable.billId, billId));
    if (bulkWriteObject.length === 0) {
      return [];
    }
    return tx.insert(billReadingsTable).values(bulkWriteObject).returning();
  });

  if (options.syncLatestReadings && billReadings.length > 0) {
    const latestReadings = billReadings.map((r) => ({
      meterId: r.isMain ? mainMeterId || r.meterId : r.meterId,
      reading: r.present,
      month,
      year,
      isMain: r.isMain ?? false,
      profileId,
      isMeterReset: r.isMeterReset ?? false,
      resetUnits: r.resetUnits ?? null,
    }));

    if (latestReadings.length > 0) {
      await bulkSaveReadings(profileId, latestReadings);
    }
  }

  return readings;
};

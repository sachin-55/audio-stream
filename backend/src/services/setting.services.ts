import { DEFAULT_METER_SETTINGS, HTTP_STATUS_CODES } from '@/constants/index.js';
import { db } from '@/database/index.js';
import { settingsTable } from '@/modelSchema/settings.js';
import { slabsTable, type InsertSlabType } from '@/modelSchema/slabs.js';
import { tariffsTable, type InsertTariffType } from '@/modelSchema/tariffs.js';
import type { ISetting } from '@/types/index.js';
import { APIError } from '@/utils/error.js';
import { eq } from 'drizzle-orm';
import { upsertMainMeter } from './meters.services.js';

export const saveDefaultMeterSettings = async (profileId: number) => {
  try {
    const meterSettings = await upsertSettings(profileId, DEFAULT_METER_SETTINGS);
    await upsertMainMeter(profileId);
    return meterSettings;
  } catch (error) {
    throw new APIError(
      'Setting Failed',
      'Failed to save default meter settings',
      HTTP_STATUS_CODES.BAD_REQUEST,
    );
  }
};

export const upsertSettings = async (profileId: number, settings: ISetting) => {
  try {
    const rate_per_unit = String(settings.ratePerUnit);
    const [setting] = await db
      .insert(settingsTable)
      .values({ profileId, ratePerUnit: rate_per_unit })
      .onConflictDoUpdate({ target: settingsTable.profileId, set: { ratePerUnit: rate_per_unit } })
      .returning();
    if (!setting) {
      throw new APIError('Setting Failed', 'Failed to save setting', HTTP_STATUS_CODES.BAD_REQUEST);
    }
    const tariff = await upsertTariffAndSlab(setting.id, settings.tariff);
    return { setting, tariff };
  } catch (error) {
    throw new APIError(
      'Setting Failed',
      'Failed to upsert meter settings',
      HTTP_STATUS_CODES.BAD_REQUEST,
    );
  }
};

const upsertTariffAndSlab = async (settingId: number, tariff: ISetting['tariff']) => {
  return await db.transaction(async (tx) => {
    const tariffBody: InsertTariffType = {
      serviceCharge: String(tariff.serviceCharge),
      settingId,
      vatFreeUnits: String(tariff.vatFreeUnits),
      vatPercentage: String(tariff.vatPercent),
    };

    // 1. Insert if new, or update if settingId already exists
    const [upsertedTariff] = await tx
      .insert(tariffsTable)
      .values(tariffBody)
      .onConflictDoUpdate({
        target: tariffsTable.settingId,
        set: {
          serviceCharge: tariffBody.serviceCharge,
          vatFreeUnits: tariffBody.vatFreeUnits,
          vatPercentage: tariffBody.vatPercentage,
        },
      })
      .returning();

    if (!upsertedTariff) {
      throw new APIError('Tariff Failed', 'Failed to save tariff', HTTP_STATUS_CODES.BAD_REQUEST);
    }

    // 2. Clear any previous slabs (safe no-op if this is a brand-new tariff)
    await tx.delete(slabsTable).where(eq(slabsTable.tariffId, upsertedTariff.id));

    if (!tariff.slabs.length) {
      return { ...upsertedTariff, slabs: [] };
    }

    // 3. Insert sorted slabs
    const slabsBody: InsertSlabType[] = [...tariff.slabs]
      .sort((a, b) => (a.upto ?? Infinity) - (b.upto ?? Infinity))
      .map((slab) => ({
        tariffId: upsertedTariff.id,
        rate: String(slab.rate),
        upto: slab.upto ?? null,
      }));

    const newSlabs = await tx.insert(slabsTable).values(slabsBody).returning();

    return { ...upsertedTariff, slabs: newSlabs };
  });
};

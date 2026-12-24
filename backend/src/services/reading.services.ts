import { db } from '@/database/index.js';
import { readingsTable } from '@/modelSchema/readings.js';
import type { IReading } from '@/types/index.js';
import { APIError } from '@/utils/error.js';
import { sql } from 'drizzle-orm';

export const bulkSaveReadings = async (profileId: number, readings: IReading[]) => {
  try {
    if (readings.length === 0) return [];

    const bulkSaveValues = readings.map((item) => ({
      profileId: profileId,
      meterId: item.meterId,
      month: item.month,
      year: item.year,
      reading: item.reading,
      isMain: item.isMain,
      isMeterReset: item.isMeterReset ?? false,
      resetUnits: item.resetUnits ?? null,
      readingDate: item.readingDate ? new Date(item.readingDate) : new Date(),
    }));

    try {
      const [savedValues] = await db
        .insert(readingsTable)
        .values(bulkSaveValues)
        .onConflictDoUpdate({
          target: [
            readingsTable.profileId,
            readingsTable.meterId,
            readingsTable.month,
            readingsTable.year,
          ],
          set: {
            reading: sql.raw(`excluded.${readingsTable.reading.name}`),
            isMeterReset: sql.raw(`excluded.${readingsTable.isMeterReset.name}`),
            resetUnits: sql.raw(`excluded.${readingsTable.resetUnits.name}`),
            readingDate: sql.raw(`excluded.${readingsTable.readingDate.name}`),
          },
        })
        .returning();

      return savedValues;
    } catch (error) {
      console.log('🚀 ~ bulkSaveReadings ~ error:', error);
    }
    return undefined;
  } catch (error) {
    throw new APIError('Readings Failed', 'Failed to save readings in bulk', 500);
  }
};

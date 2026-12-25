const prisma = require("../prismaClient");

/**
 * Pure helper to decide which room a legacy settlement (created before
 * settlements.room_id existed) belongs to.
 *
 * Rules:
 * 1. Only consider rooms that contain both the payer and receiver.
 * 2. Prefer rooms that already existed when the settlement was created.
 * 3. Prefer rooms that have at least one expense involving both users.
 * 4. Break ties by choosing the oldest room (createdAt ascending).
 */
function pickRoomForLegacySettlement(settlement, rooms) {
  const { payer, receiver, date } = settlement;
  const settlementTime = new Date(date).getTime();

  const candidates = rooms.filter(
    (room) => room.memberIds.has(payer) && room.memberIds.has(receiver)
  );
  if (candidates.length === 0) return null;

  const existedBefore = candidates.filter(
    (room) => new Date(room.createdAt).getTime() <= settlementTime
  );
  const pool = existedBefore.length > 0 ? existedBefore : candidates;

  const withSharedExpense = pool.filter((room) =>
    room.hasExpenseForPair(payer, receiver)
  );
  const bestPool = withSharedExpense.length > 0 ? withSharedExpense : pool;

  bestPool.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  return bestPool[0].id;
}

/**
 * Ensures the `settlements.room_id` column, index, and FK exist in PostgreSQL
 * and safely backfills legacy settlements into their originating room so
 * different workspaces never mix balances or payment messages.
 *
 * Safe and idempotent to run on every server startup.
 */
async function ensureSettlementRoomScope() {
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "settlements" ADD COLUMN IF NOT EXISTS "room_id" TEXT;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "settlements_room_id_idx" ON "settlements"("room_id");
  `);

  await prisma.$executeRawUnsafe(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'settlements_room_id_fkey'
      ) THEN
        ALTER TABLE "settlements"
          ADD CONSTRAINT "settlements_room_id_fkey"
          FOREIGN KEY ("room_id") REFERENCES "rooms"("id")
          ON DELETE CASCADE ON UPDATE CASCADE;
      END IF;
    END $$;
  `);

  const legacySettlements = await prisma.settlement.findMany({
    where: { roomId: null },
    select: { id: true, payer: true, receiver: true, date: true },
    orderBy: { date: "asc" },
  });

  if (legacySettlements.length === 0) return;

  const rooms = await prisma.room.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      createdAt: true,
      members: { select: { userId: true } },
      expenses: {
        select: {
          paidBy: true,
          shares: { select: { memberId: true } },
        },
      },
    },
  });

  const roomMeta = rooms.map((room) => {
    const memberIds = new Set(room.members.map((m) => m.userId));
    const pairKeys = new Set();

    for (const exp of room.expenses) {
      for (const share of exp.shares) {
        pairKeys.add(`${exp.paidBy}:${share.memberId}`);
        pairKeys.add(`${share.memberId}:${exp.paidBy}`);
      }
    }

    return {
      id: room.id,
      createdAt: room.createdAt,
      memberIds,
      hasExpenseForPair: (a, b) => pairKeys.has(`${a}:${b}`),
    };
  });

  let updated = 0;
  for (const s of legacySettlements) {
    const targetRoomId = pickRoomForLegacySettlement(s, roomMeta);
    if (!targetRoomId) continue;

    await prisma.settlement.update({
      where: { id: s.id },
      data: { roomId: targetRoomId },
    });
    updated++;
  }

  console.log(
    `[ensureSchema] Scoped ${updated}/${legacySettlements.length} legacy settlement(s) to their rooms.`
  );
}

module.exports = { ensureSettlementRoomScope, pickRoomForLegacySettlement };

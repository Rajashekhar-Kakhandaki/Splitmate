const test = require("node:test");
const assert = require("node:assert/strict");
const { pickRoomForLegacySettlement } = require("./ensureSchema");

function makeRoom({ id, createdAt, members, pairs = [] }) {
  const pairSet = new Set();
  for (const [a, b] of pairs) {
    pairSet.add(`${a}:${b}`);
    pairSet.add(`${b}:${a}`);
  }
  return {
    id,
    createdAt: new Date(createdAt),
    memberIds: new Set(members),
    hasExpenseForPair: (a, b) => pairSet.has(`${a}:${b}`),
  };
}

test("assigns legacy settlement to older DSATM Boys room, not new empty Goa room", () => {
  const rooms = [
    makeRoom({
      id: "dsatm-boys",
      createdAt: "2026-08-01T00:00:00Z",
      members: ["u1", "u2", "u3"],
      pairs: [["u1", "u2"]],
    }),
    makeRoom({
      id: "goa-trip",
      createdAt: "2026-12-25T00:00:00Z",
      members: ["u1", "u2"],
      pairs: [],
    }),
  ];

  const settlement = {
    id: "s1",
    payer: "u1",
    receiver: "u2",
    date: "2026-10-15T00:00:00Z",
  };

  assert.equal(pickRoomForLegacySettlement(settlement, rooms), "dsatm-boys");
});

test("prefers room with shared expenses between the pair when multiple rooms existed before settlement", () => {
  const rooms = [
    makeRoom({
      id: "old-empty-room",
      createdAt: "2026-07-01T00:00:00Z",
      members: ["u1", "u2"],
      pairs: [],
    }),
    makeRoom({
      id: "dsatm-boys",
      createdAt: "2026-08-01T00:00:00Z",
      members: ["u1", "u2"],
      pairs: [["u1", "u2"]],
    }),
  ];

  const settlement = {
    id: "s2",
    payer: "u1",
    receiver: "u2",
    date: "2026-10-15T00:00:00Z",
  };

  assert.equal(pickRoomForLegacySettlement(settlement, rooms), "dsatm-boys");
});

test("returns null when no room contains both payer and receiver", () => {
  const rooms = [
    makeRoom({
      id: "room-a",
      createdAt: "2026-08-01T00:00:00Z",
      members: ["u1", "u3"],
      pairs: [],
    }),
  ];

  const settlement = {
    id: "s3",
    payer: "u1",
    receiver: "u2",
    date: "2026-10-15T00:00:00Z",
  };

  assert.equal(pickRoomForLegacySettlement(settlement, rooms), null);
});

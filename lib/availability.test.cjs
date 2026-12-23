// Shows the gap that's kept around something that's already on, from 11:30 to
// 12:30, with a buffer of 0, 15 and 30 minutes: which times are offered, and
// that those are the very ones that can be booked.
//
//   npm test
//
// Google's calendar and the storage are stand-ins, kept in memory. There are no
// keys for email, payments or notifications, so nothing leaves this computer.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { mock, test } = require("node:test");
const ts = require("typescript");

// The site's code is in TypeScript, so it's translated as it's loaded.
require.extensions[".ts"] = (module, file) => {
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: "commonjs", target: "es2021", esModuleInterop: true },
  });
  module._compile(outputText, file);
};

for (const name of Object.keys(process.env)) {
  if (/^(RESEND|STRIPE|VAPID)_/.test(name)) delete process.env[name];
}
for (const name of ["GOOGLE_CLIENT_EMAIL", "GOOGLE_PRIVATE_KEY", "GOOGLE_CALENDAR_ID"]) {
  process.env[name] = "stand-in";
}
for (const name of ["CLOUDFLARE_API", "CLOUDFLARE_ACCOUNT_ID"]) process.env[name] = "stand-in";

const { google } = require("googleapis");
const { getAvailableSlots } = require("./availability");
const { book } = require("./bookingDesk");
const { TIMEZONE, getService } = require("./site");
const { dayInTimeZone, parseISODate, zonedWallTimeToUtc } = require("./time");

let calendar = [];
mock.method(google, "calendar", () => ({
  freebusy: {
    // Like Google, it leaves out whatever isn't on between the times it's asked about.
    query: async ({ requestBody: { timeMin, timeMax } }) => ({
      data: {
        calendars: {
          "stand-in": { busy: calendar.filter((b) => b.start < timeMax && b.end > timeMin) },
        },
      },
    }),
  },
  events: { insert: async () => ({}) },
}));

const storage = new Map();
mock.method(globalThis, "fetch", async (url, { method, body } = {}) => {
  const [, key] = url.match(/^https:\/\/api\.cloudflare\.com\/.*\/objects\/(.+)$/);
  if (method === "PUT") storage.set(key, body);
  return new Response(storage.get(key), { status: storage.has(key) ? 200 : 404 });
});
// Saving waits a moment to see whether the change stayed. Here it always does.
mock.method(globalThis, "setTimeout", (done) => setImmediate(done));

const MINUTE = 60_000;
const consult = getService("phone-consultation"); // it takes an hour

// A week from now is far enough ahead to book.
const day = dayInTimeZone(new Date(Date.now() + 7 * 24 * 60 * MINUTE), TIMEZONE);
const at = (time) => {
  const [hour, minute] = time.split(":").map(Number);
  return zonedWallTimeToUtc({ ...parseISODate(day), hour, minute }, TIMEZONE).toISOString();
};
const period = (start, end) => ({ start: at(start), end: at(end) });

/** Open from 9 to 5, with a time every quarter of an hour and this already on. */
function setUp({ bufferMinutes, onGoogle = [], bookedHere = [] }) {
  calendar = onGoogle;
  storage.clear();
  const settings = {
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    dayStartHour: 9,
    dayEndHour: 17,
    slotIntervalMinutes: 15,
    bufferMinutes,
  };
  storage.set("booking/settings.json", JSON.stringify(settings));
  storage.set("booking/bookings.json", JSON.stringify(bookedHere));
}

/** Every time there could be, from 9:00 to 4:00. */
const QUARTERS = Array.from({ length: 29 }, (_, i) =>
  new Date(Date.parse(at("9:00")) + i * 15 * MINUTE).toISOString(),
);

const offered = async () => (await getAvailableSlots(day, consult)).map((slot) => slot.start);

/** The times that are accepted, trying each of them as if it were the only one. */
async function accepted(already) {
  const taken = [];
  for (const start of QUARTERS) {
    setUp(already);
    const form = { name: "Test", email: "test@example.com", phone: "802 555 0100" };
    try {
      await book(
        { serviceId: consult.id, start, ...form },
        { origin: "http://localhost", isAdmin: false },
      );
      taken.push(start);
    } catch (err) {
      if (err.status !== 409) throw err; // 409: "that time was just taken"
    }
  }
  return taken;
}

const bookedAgo = (minutes, more) => ({
  id: "already-on",
  serviceId: consult.id,
  start: at("11:30"),
  booked: new Date(Date.now() - minutes * MINUTE).toISOString(),
  ...more,
});

const ALREADY_ON = {
  "on Google's calendar": { onGoogle: [period("11:30", "12:30")] },
  "just booked on the site": { bookedHere: [bookedAgo(1)] },
  // By now it's Google's calendar that decides about it.
  "booked on the site an hour ago": {
    onGoogle: [period("11:30", "12:30")],
    bookedHere: [bookedAgo(60, { onCalendar: true })],
  },
};

const EXPECTED = [
  { bufferMinutes: 0, lastBefore: "10:30", firstAfter: "12:30" },
  { bufferMinutes: 15, lastBefore: "10:15", firstAfter: "12:45" },
  { bufferMinutes: 30, lastBefore: "10:00", firstAfter: "13:00" },
];

for (const [where, on] of Object.entries(ALREADY_ON)) {
  for (const { bufferMinutes, lastBefore, firstAfter } of EXPECTED) {
    test(`buffer ${bufferMinutes}, 11:30–12:30 ${where}: an hour can start by ${lastBefore} or from ${firstAfter}`, async () => {
      const already = { bufferMinutes, ...on };
      setUp(already);
      const open = QUARTERS.filter((t) => t <= at(lastBefore) || t >= at(firstAfter));
      assert.deepEqual(await offered(), open);
      assert.deepEqual(await accepted(already), open);
    });
  }
}

test("the gap is also kept from what ends as the day opens, or starts as it closes", async () => {
  const already = { bufferMinutes: 15, onGoogle: [period("8:00", "9:00"), period("17:00", "18:00")] };
  setUp(already);
  const open = QUARTERS.filter((t) => t >= at("9:15") && t <= at("15:45"));
  assert.deepEqual(await offered(), open);
  assert.deepEqual(await accepted(already), open);
});

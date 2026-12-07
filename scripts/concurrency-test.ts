// Proves the "no double booking" rule: many users try to book the SAME slot at the SAME time.
// Run the server first, then:  bun run test:race
const BASE = process.env.BASE_URL ?? "http://localhost:8000/api";
const USERS = 8;

const post = (path: string, body: unknown, token?: string) =>
  fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });

const run = async () => {
  const stamp = Date.now();
  const tokens: string[] = [];

  for (let i = 0; i < USERS; i++) {
    const creds = { email: `race${stamp}_${i}@example.com`, password: "Passw0rd123" };
    await post("/auth/signup", { name: `Racer ${i}`, ...creds });
    const login = await (await post("/auth/login", creds)).json();
    tokens.push(login.token);
  }

  // a random day 30-200 days ahead, 10:00 slot, so reruns don't collide
  const d = new Date(Date.now() + (30 + Math.floor(Math.random() * 170)) * 86_400_000);
  const date = d.toISOString().slice(0, 10);

  console.log(`${USERS} users booking ${date} 10:00 at the same time...`);
  const responses = await Promise.all(
    tokens.map((t, i) => post("/appointments", { title: `Racer ${i}`, date, time: "10:00" }, t))
  );
  const codes = responses.map((r) => r.status);
  console.log("Status codes:", codes.join(", "));

  const ok = codes.filter((c) => c === 201).length;
  const conflict = codes.filter((c) => c === 409).length;
  console.log(ok === 1 && conflict === USERS - 1 ? "PASS: exactly one booking succeeded" : "FAIL: check the unique index");
};

run();

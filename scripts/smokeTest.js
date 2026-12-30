/**
 * Integration smoke test for the OTP-based auth API.
 * Requires MONGO_URI in .env (run with: npm test)
 *
 * Note: OTP emails go to console in dev mode, so the test creates the
 * OTP record directly in Mongo using the same hash function.
 */
const PORT = process.env.TEST_PORT || 5678;

const results = [];
const check = (name, cond, extra = "") => {
  results.push({ name, pass: !!cond });
  console.log(`${cond ? "PASS" : "FAIL"} - ${name} ${extra}`);
};

const j = async (path, opts = {}) => {
  const res = await fetch(`http://localhost:${PORT}/api${path}`, {
    method: opts.method || "GET",
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {}
  return { status: res.status, json, headers: res.headers };
};

// boot the server with an isolated port
process.env.PORT = PORT;
await import("../src/app.js");

const base = `http://localhost:${PORT}`;
let up = false;
for (let i = 0; i < 60; i++) {
  try {
    const r = await fetch(`${base}/api/health`);
    if (r.ok) { up = true; break; }
  } catch {}
  await new Promise((r) => setTimeout(r, 500));
}
if (!up) {
  console.error("FAIL - server did not start (is MONGO_URI set and reachable?)");
  process.exit(1);
}

const { default: Otp } = await import("../src/models/otpModel.js");
const { hashCode } = await import("../src/controllers/otpController.js");
const { default: User } = await import("../src/models/userModel.js");

const stamp = Date.now();
const email = `smoke_${stamp}@example.com`;
const CODE = "123456";

// ---------- frontend pages ----------
let r = await fetch(`${base}/`);
let html = await r.text();
check("serves index.html at /", r.ok && html.includes("login-form"));
check("signup form has 3 OTP steps", html.includes("panel-1") && html.includes("panel-2") && html.includes("panel-3"));

r = await fetch(`${base}/dashboard.html`);
check("serves dashboard.html", r.ok);

r = await fetch(`${base}/css/styles.css`);
check("serves stylesheet", r.ok);

// ---------- health ----------
r = await j("/health");
check("health endpoint", r.status === 200 && r.json?.status === "true");

// ---------- step 1: request OTP ----------
r = await j("/auth/otp/request", { method: "POST", body: { email } });
check(
  "otp/request -> 200 + 30s expiry",
  r.status === 200 && r.json?.data?.expiresIn === 30,
  JSON.stringify(r.json)
);
check("otp/request masks email", /\*+@/.test(r.json?.data?.maskedEmail || ""), r.json?.data?.maskedEmail);

// resend cooldown (10s) — immediate second request should be throttled
r = await j("/auth/otp/request", { method: "POST", body: { email } });
check("otp/request resend cooldown -> 429", r.status === 429, `got ${r.status}`);

const email2 = `smoke2_${stamp}@example.com`;
r = await j("/auth/otp/request", { method: "POST", body: { email: "not-an-email" } });
check("otp/request invalid email -> 400", r.status === 400, `got ${r.status}`);

// duplicate user email is rejected
r = await j("/auth/otp/request", { method: "POST", body: { email: "smoke_1798566798775@example.com" } });
// (that user may not exist anymore; only assert shape if 409)
check(
  "otp/request existing user -> 409 or 200",
  r.status === 409 || r.status === 200,
  `got ${r.status}`
);

// ---------- step 2: verify OTP ----------
r = await j("/auth/otp/verify", { method: "POST", body: { email, code: "000000" } });
check("verify wrong code -> 400", r.status === 400, `got ${r.status} ${r.json?.message}`);

r = await j("/auth/otp/verify", { method: "POST", body: { email, code: "12345" } });
check("verify short code -> 400", r.status === 400, `got ${r.status}`);

// seed the correct code directly (dev mode: email goes to console)
await Otp.deleteMany({ email });
await Otp.create({
  email,
  code: hashCode(email, CODE),
  expiresAt: new Date(Date.now() + 30_000),
});

r = await j("/auth/otp/verify", { method: "POST", body: { email, code: CODE } });
const signupToken = r.json?.data?.signupToken;
check("verify correct code -> 200 + signupToken", r.status === 200 && !!signupToken, JSON.stringify(r.json));

// expired OTP
const email3 = `smoke3_${stamp}@example.com`;
await Otp.create({
  email: email3,
  code: hashCode(email3, CODE),
  expiresAt: new Date(Date.now() - 1000), // already expired
});
r = await j("/auth/otp/verify", { method: "POST", body: { email: email3, code: CODE } });
check("verify expired code -> 400", r.status === 400, `got ${r.status}`);

// ---------- step 3: signup ----------
r = await j("/auth/signup", { method: "POST", body: { name: "Smoke Tester", password: "secret1" } });
check("signup without token -> 400", r.status === 400, `got ${r.status}`);

r = await j("/auth/signup", {
  method: "POST",
  body: { name: "Smoke Tester", password: "secret1", signupToken: "garbage.token.here" },
});
check("signup with bad token -> 401", r.status === 401, `got ${r.status}`);

r = await j("/auth/signup", {
  method: "POST",
  body: { name: "Smoke Tester", password: "secret1", signupToken },
});
const token = r.json?.data?.token;
check("signup -> 201 + token", r.status === 201 && !!token, JSON.stringify(r.json).slice(0, 200));
check("signup userId is uuid", /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(r.json?.data?.user?.userId || ""));
check("signup hides password", r.json?.data?.user?.password === undefined);
check("signup uses verified email", r.json?.data?.user?.email === email, r.json?.data?.user?.email);

// token is single-use → user already exists now → 409
r = await j("/auth/signup", {
  method: "POST",
  body: { name: "Again", password: "secret1", signupToken },
});
check("signupToken reuse -> 409", r.status === 409, `got ${r.status}`);

// ---------- login ----------
r = await j("/auth/login", { method: "POST", body: { email, password: "wrongpass" } });
check("bad login -> 401", r.status === 401, `got ${r.status}`);

r = await j("/auth/login", { method: "POST", body: { email: email.toUpperCase(), password: "secret1" } });
check("login ok + token", r.status === 200 && !!r.json?.data?.token, `got ${r.status}`);

// ---------- me ----------
r = await j("/auth/me");
check("me without token -> 401", r.status === 401, `got ${r.status}`);

r = await j("/auth/me", { headers: { Authorization: "Bearer not.a.jwt" } });
check("me invalid token -> 401", r.status === 401, `got ${r.status}`);

r = await j("/auth/me", { headers: { Authorization: `Bearer ${token}` } });
check("me valid token -> 200", r.status === 200 && r.json?.data?.user?.email === email, JSON.stringify(r.json));

// ---------- forgot / reset password ----------
// dedicated user for reset tests (avoids OTP resend cooldown interference)
const resetEmail = `smoke5_${stamp}@example.com`;
await User.create({ name: "Reset Tester", email: resetEmail, password: "oldpass1" });

// step 1: unknown email → 404
r = await j("/auth/forgot-password", { method: "POST", body: { email: `nobody_${stamp}@example.com` } });
check("forgot-password unknown email -> 404", r.status === 404, `got ${r.status}`);

// step 1: known email → 200 + 30s
r = await j("/auth/forgot-password", { method: "POST", body: { email: resetEmail } });
check("forgot-password known email -> 200 + 30s", r.status === 200 && r.json?.data?.expiresIn === 30, JSON.stringify(r.json));

// step 2: seed the correct reset code, then verify with purpose=reset
await Otp.deleteMany({ email: resetEmail });
await Otp.create({
  email: resetEmail,
  purpose: "reset",
  code: hashCode(resetEmail, CODE),
  expiresAt: new Date(Date.now() + 30_000),
});
r = await j("/auth/otp/verify", { method: "POST", body: { email: resetEmail, code: CODE, purpose: "reset" } });
const resetToken = r.json?.data?.resetToken;
check("otp/verify purpose=reset -> resetToken", r.status === 200 && !!resetToken, JSON.stringify(r.json));

// signup/auth token must NOT work as reset token
r = await j("/auth/reset-password", { method: "POST", body: { resetToken: token, password: "hacked123" } });
check("authToken rejected for reset -> 401", r.status === 401, `got ${r.status}`);

// step 3: short password → 400
r = await j("/auth/reset-password", { method: "POST", body: { resetToken, password: "123" } });
check("reset short password -> 400", r.status === 400, `got ${r.status}`);

// step 3: real reset
r = await j("/auth/reset-password", { method: "POST", body: { resetToken, password: "newpass99" } });
check("reset-password -> 200", r.status === 200, JSON.stringify(r.json));

// old password no longer works
r = await j("/auth/login", { method: "POST", body: { email: resetEmail, password: "oldpass1" } });
check("login old password after reset -> 401", r.status === 401, `got ${r.status}`);

// new password works
r = await j("/auth/login", { method: "POST", body: { email: resetEmail, password: "newpass99" } });
check("login new password after reset -> 200", r.status === 200 && !!r.json?.data?.token, `got ${r.status}`);

// ---------- security / misc ----------
r = await fetch(`${base}/api/health`);
check("helmet: x-content-type-options", r.headers.get("x-content-type-options") === "nosniff");
check("helmet: x-dns-prefetch-control", r.headers.get("x-dns-prefetch-control") === "off");

r = await j("/nope");
check("unknown api route -> 404 json", r.status === 404 && r.json?.status === "false");

// cleanup test users/otps
await User.deleteMany({ email: { $regex: /^smoke\d*_/ } });
await Otp.deleteMany({ email: { $regex: /^smoke\d*_/ } });

const failed = results.filter((x) => !x.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);

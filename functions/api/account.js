const sessionDuration = 30 * 24 * 60 * 60;
const cookieName = "__Host-tower_session";
const encoder = new TextEncoder();
const upgradeKeys = [
  "power", "armor", "starting-funds", "tower-power-rapid", "tower-power-sniper",
  "tower-power-frost", "tower-power-lightning", "tower-power-fire", "tower-power-poison",
  "tower-power-cannon", "tower-power-sunder", "tower-power-gold"
];

function reply(body, status = 200, cookie) {
  const headers = {"Cache-Control":"no-store"};
  if (cookie) headers["Set-Cookie"] = cookie;
  return Response.json(body, {status, headers});
}

function sessionCookie(token, maxAge) {
  return cookieName + "=" + token + "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=" + maxAge;
}

function hex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

function randomHex(length) {
  return hex(crypto.getRandomValues(new Uint8Array(length)));
}

async function tokenHash(token) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(token))));
}

async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name:"PBKDF2", hash:"SHA-256", iterations:100000, salt:encoder.encode(salt)
  }, key, 256);
  return hex(new Uint8Array(bits));
}

function hashesMatch(actual, expected) {
  let difference = actual.length ^ expected.length;
  for (let i = 0; i < actual.length; i++) difference |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return difference === 0;
}

export async function sessionToken(request) {
  const token = request.headers.get("Cookie")?.match(/(?:^|;\s*)__Host-tower_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  return token ? tokenHash(token) : null;
}

export async function findSession(db, token) {
  if (!token) return null;
  return db.prepare(`
    SELECT users.user_id, users.user_name FROM sessions
    JOIN users ON users.user_id = sessions.user_id
    WHERE sessions.token_hash = ? AND datetime(sessions.expires_at) > CURRENT_TIMESTAMP
  `).bind(token).first();
}

const achievementKeys = ["totalKills", "bossKills", "totalMerges", "highestTower", "flawlessWave"];
function achievementStats(data) {
  return Object.fromEntries(achievementKeys.map(key => [key, data[key] ?? 0]));
}

function parseProgress(progress) {
  if (!progress || typeof progress !== "object") return null;
  const keys = ["crystals", "bestWave", "bestWaveRavine", "crystalRemainder", "freeUpgradeCost", ...upgradeKeys];
  if (!keys.every(key => Number.isSafeInteger(progress[key]) && progress[key] >= 0)) return null;
  if (progress.crystalRemainder >= 10) return null;
  const upgradeCost = upgradeKeys.reduce((sum, key) => sum + progress[key] * (9 + 3 * progress[key]), 0);
  if (!Number.isSafeInteger(upgradeCost) || progress.freeUpgradeCost > upgradeCost ||
      !Number.isSafeInteger(progress.crystals + upgradeCost)) return null;
  if (Object.hasOwn(progress, "bestWaveVolcano")) {
    if (!Number.isSafeInteger(progress.bestWaveVolcano) || progress.bestWaveVolcano < 0) return null;
    keys.push("bestWaveVolcano");
  }
  const stats = achievementStats(progress);
  if (!Object.values(stats).every(value => Number.isSafeInteger(value) && value >= 0)) return null;
  return {...Object.fromEntries(keys.map(key => [key, progress[key]])), ...stats};
}

function readObject(value) {
  const result = JSON.parse(value);
  return result && typeof result === "object" ? result : {};
}

async function readSave(db, user) {
  const row = await db.prepare(`
    SELECT crystal, max_wave, wave_data, upgrade_data, version FROM save_data WHERE user_id = ?
  `).bind(user.user_id).first();
  if (!row) return {username:user.user_name, version:0, progress:null};
  const wave = readObject(row.wave_data);
  const upgrades = readObject(row.upgrade_data);
  const progress = parseProgress({
    crystals:row.crystal, bestWave:row.max_wave,
    bestWaveRavine:wave.bestWaveRavine ?? 0, bestWaveVolcano:wave.bestWaveVolcano ?? 0,
    crystalRemainder:wave.crystalRemainder ?? 0,
    ...achievementStats(wave),
    freeUpgradeCost:upgrades.freeUpgradeCost ?? 0,
    ...Object.fromEntries(upgradeKeys.map(key => [key, upgrades[key] ?? 0]))
  });
  if (!progress) throw new Error("Invalid stored progress");
  return {username:user.user_name, version:row.version, progress};
}

async function authenticate(context, db, body, previousToken) {
  const {action, username, password} = body;
  if (!["login", "register"].includes(action) ||
      typeof username !== "string" || username.length < 3 || username.length > 24 || /[^a-zA-Z0-9_]/.test(username) ||
      typeof password !== "string" || password.length < 8 || password.length > 128) {
    return reply({error:"invalid_credentials"}, 400);
  }
  if (context.env.AUTH_RATE_LIMIT) {
    const ip = context.request.headers.get("CF-Connecting-IP") ?? "unknown";
    const limit = await context.env.AUTH_RATE_LIMIT.limit({key:ip});
    if (!limit.success) return reply({error:"rate_limited"}, 429);
  }

  let user;
  if (action === "register") {
    const salt = randomHex(16);
    const hash = await passwordHash(password, salt);
    user = await db.prepare(`
      INSERT INTO users (user_id, user_name, password_hash, password_salt)
      VALUES (?, ?, ?, ?) ON CONFLICT(user_name) DO NOTHING RETURNING user_id, user_name
    `).bind(crypto.randomUUID(), username, hash, salt).first();
    if (!user) return reply({error:"username_taken"}, 409);
  } else {
    user = await db.prepare(`
      SELECT user_id, user_name, password_hash, password_salt FROM users WHERE user_name = ?
    `).bind(username).first();
    const hash = await passwordHash(password, user?.password_salt ?? "00000000000000000000000000000000");
    if (!hashesMatch(hash, user?.password_hash ?? "0".repeat(64)) || !user) {
      return reply({error:"login_failed"}, 401);
    }
  }

  const token = randomHex(32);
  const expires = new Date(Date.now() + sessionDuration * 1000).toISOString();
  const save = await readSave(db, user);
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE user_id = ? AND datetime(expires_at) <= CURRENT_TIMESTAMP").bind(user.user_id),
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(previousToken),
    db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
      .bind(await tokenHash(token), user.user_id, expires),
    db.prepare("UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE user_id = ?").bind(user.user_id)
  ]);
  return reply(save, 200, sessionCookie(token, sessionDuration));
}

async function writeSave(db, user, body) {
  const progress = parseProgress(body.progress);
  const {version} = body;
  if (!progress || !Number.isSafeInteger(version) || version < 0) return reply({error:"invalid_save"}, 400);
  const wave = JSON.stringify({bestWaveRavine:progress.bestWaveRavine,
    bestWaveVolcano:progress.bestWaveVolcano, crystalRemainder:progress.crystalRemainder,
    ...achievementStats(progress)});
  const upgrades = JSON.stringify({
    freeUpgradeCost:progress.freeUpgradeCost,
    ...Object.fromEntries(upgradeKeys.map(key => [key, progress[key]]))
  });
  const fields = [progress.crystals, progress.bestWave, wave, upgrades];
  const result = version === 0
    ? await db.prepare(`
        INSERT INTO save_data (user_id, crystal, max_wave, wave_data, upgrade_data, version)
        VALUES (?, ?, ?, ?, ?, 1)
        ON CONFLICT(user_id) DO UPDATE SET crystal = excluded.crystal, max_wave = excluded.max_wave,
          wave_data = excluded.wave_data, upgrade_data = excluded.upgrade_data, version = 1,
          updated_at = CURRENT_TIMESTAMP WHERE save_data.version = 0 RETURNING version
      `).bind(user.user_id, ...fields).first()
    : await db.prepare(`
        UPDATE save_data SET crystal = ?, max_wave = ?, wave_data = ?, upgrade_data = ?,
          version = version + 1, updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ? AND version = ? RETURNING version
      `).bind(...fields, user.user_id, version).first();
  if (result) return reply(result);
  const latest = await readSave(db, user);
  if (JSON.stringify(latest.progress) === JSON.stringify(progress)) return reply({version:latest.version});
  return reply({error:"save_conflict"}, 409);
}

export async function onRequest(context) {
  const {request, env} = context;
  const method = request.method;
  if (!["GET", "POST", "PUT", "DELETE"].includes(method)) return reply({error:"method_not_allowed"}, 405);
  if (method !== "GET" && request.headers.get("Origin") !== new URL(request.url).origin) {
    return reply({error:"invalid_origin"}, 403);
  }
  try {
    const token = await sessionToken(request);
    if (method === "DELETE") {
      if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(token).run();
      return reply({}, 200, sessionCookie("", 0));
    }
    if (method === "GET") {
      const user = await findSession(env.DB, token);
      return reply(user ? await readSave(env.DB, user) : {username:null});
    }
    const contentType = request.headers.get("Content-Type")?.split(";")[0];
    if (contentType !== "application/json") return reply({error:"invalid_request"}, 415);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return reply({error:"invalid_request"}, 400);
    if (method === "POST") return await authenticate(context, env.DB, body, token);
    const user = await findSession(env.DB, token);
    if (!user || body.username !== user.user_name) return reply({error:"session_expired"}, 401);
    return await writeSave(env.DB, user, body);
  } catch (error) {
    console.error("Account API request failed", error);
    return reply({error:"service_unavailable"}, 503);
  }
}

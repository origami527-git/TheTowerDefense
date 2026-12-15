import {findSession, sessionToken} from "./account.js";

const categories = new Map([["bug","不具合"], ["idea","要望"], ["other","その他"]]);

export async function onRequestPost({request, env}) {
  const fail = status => Response.json({ok:false}, {status});
  if (request.headers.get("Origin") !== new URL(request.url).origin) return fail(403);
  if (request.headers.get("Content-Type")?.split(";")[0].trim() !== "application/json") return fail(415);
  if (Number(request.headers.get("Content-Length")) > 65536) return fail(413);
  try {
    if (env.INQUIRY_RATE_LIMIT) {
      const key = request.headers.get("CF-Connecting-IP") || "unknown";
      if (!(await env.INQUIRY_RATE_LIMIT.limit({key})).success) return fail(429);
    }
    const body = await request.json().catch(() => null);
    const category = categories.get(body?.category);
    if (!category || ![body.subject, body.message, body.email ?? ""].every(v => typeof v === "string")) return fail(400);
    const subject = body.subject.trim();
    const message = body.message.trim();
    const email = body.email?.trim();
    if (!subject || subject.length > 115 || !message || message.length > 4000 ||
        (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))) return fail(400);
    const user = await findSession(env.DB, await sessionToken(request));
    await env.DB.prepare(
      "INSERT INTO inquiries (user_id, reply_email, subject, message) VALUES (?, ?, ?, ?)"
    ).bind(user?.user_id ?? null, email || null, "【" + category + "】" + subject, message).run();
    return Response.json({ok:true}, {status:201});
  } catch {
    return fail(500);
  }
}

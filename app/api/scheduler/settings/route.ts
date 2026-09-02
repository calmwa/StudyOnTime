import { NextResponse } from "next/server";
import { getDb, ensureTenantUser } from "@/lib/db";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";

const DEFAULTS = {
  max_hours_per_day: 4,
  plan_days: 14,
  auto_redistribute: false,
};

/**
 * GET /api/scheduler/settings
 * Returns current scheduler preferences for the authenticated user.
 */
export async function GET(req: Request) {
  try {
    const db = getDb();
    const userId = requireTenantUserId(req);
    ensureTenantUser(userId);

    // Scheduler prefs are stored as a JSON blob in user_settings under key 'scheduler_prefs'
    const prefsRow = db.prepare(
      "SELECT value FROM settings WHERE key = ?"
    ).get(`scheduler_prefs_${userId}`) as { value?: string } | undefined;

    let prefs = { ...DEFAULTS };
    if (prefsRow?.value) {
      try {
        prefs = { ...DEFAULTS, ...JSON.parse(prefsRow.value) };
      } catch {
        /* ignore malformed */
      }
    }

    return NextResponse.json({ success: true, settings: prefs });
  } catch (err: any) {
    const authResponse = authErrorResponse(err);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

/**
 * POST /api/scheduler/settings
 * Saves scheduler preferences for the authenticated user.
 */
export async function POST(req: Request) {
  try {
    const db = getDb();
    const userId = requireTenantUserId(req);
    ensureTenantUser(userId);

    const body = await req.json();
    const maxHours = Number(body.max_hours_per_day);
    const planDays = Number(body.plan_days);

    const prefs = {
      max_hours_per_day: Number.isFinite(maxHours) && maxHours >= 1 && maxHours <= 16
        ? maxHours
        : DEFAULTS.max_hours_per_day,
      plan_days: Number.isFinite(planDays) && planDays >= 3 && planDays <= 30
        ? planDays
        : DEFAULTS.plan_days,
      auto_redistribute: Boolean(body.auto_redistribute ?? DEFAULTS.auto_redistribute),
    };

    db.prepare(
      "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)"
    ).run(`scheduler_prefs_${userId}`, JSON.stringify(prefs));

    return NextResponse.json({ success: true, settings: prefs });
  } catch (err: any) {
    const authResponse = authErrorResponse(err);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

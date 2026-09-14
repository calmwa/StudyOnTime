import { NextResponse } from "next/server";
import { getDb, ensureTenantUser } from "@/lib/db";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensurePrismaTenantUser, isMysqlConfigured, prisma } from "@/lib/prisma";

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
    const userId = requireTenantUserId(req);
    if (isMysqlConfigured()) {
      await ensurePrismaTenantUser(userId);
      const row = await prisma.userSettings.findUnique({ where: { userId }, select: { schedulerPrefsJson: true } });
      let settings = { ...DEFAULTS };
      if (row?.schedulerPrefsJson) { try { settings = { ...DEFAULTS, ...JSON.parse(row.schedulerPrefsJson) }; } catch { /* ignore malformed settings */ } }
      return NextResponse.json({ success: true, settings });
    }
    const db = getDb();
    ensureTenantUser(userId);

    const prefsRow = db.prepare(
      "SELECT scheduler_prefs_json FROM user_settings WHERE user_id = ?"
    ).get(userId) as { scheduler_prefs_json?: string } | undefined;

    let prefs = { ...DEFAULTS };
    if (prefsRow?.scheduler_prefs_json) {
      try {
        prefs = { ...DEFAULTS, ...JSON.parse(prefsRow.scheduler_prefs_json) };
      } catch {
        /* ignore malformed */
      }
    }

    return NextResponse.json({ success: true, settings: prefs });
  } catch (err: any) {
    const authResponse = authErrorResponse(err);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: "The request could not be completed. Please try again." }, { status: 500 });
  }
}

/**
 * POST /api/scheduler/settings
 * Saves scheduler preferences for the authenticated user.
 */
export async function POST(req: Request) {
  try {
    const userId = requireTenantUserId(req);
    if (isMysqlConfigured()) {
      await ensurePrismaTenantUser(userId);
      const body = await req.json();
      const maxHours = Number(body.max_hours_per_day); const planDays = Number(body.plan_days);
      const settings = { max_hours_per_day: Number.isFinite(maxHours) && maxHours >= 1 && maxHours <= 16 ? maxHours : DEFAULTS.max_hours_per_day, plan_days: Number.isFinite(planDays) && planDays >= 3 && planDays <= 30 ? planDays : DEFAULTS.plan_days, auto_redistribute: Boolean(body.auto_redistribute ?? DEFAULTS.auto_redistribute) };
      await prisma.userSettings.upsert({ where: { userId }, update: { schedulerPrefsJson: JSON.stringify(settings) }, create: { userId, schedulerPrefsJson: JSON.stringify(settings) } });
      return NextResponse.json({ success: true, settings });
    }
    const db = getDb();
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

    db.prepare(`
      INSERT INTO user_settings (user_id, scheduler_prefs_json, updated_at)
      VALUES (?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(user_id) DO UPDATE SET scheduler_prefs_json=excluded.scheduler_prefs_json, updated_at=excluded.updated_at
    `).run(userId, JSON.stringify(prefs));

    return NextResponse.json({ success: true, settings: prefs });
  } catch (err: any) {
    const authResponse = authErrorResponse(err);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: "The request could not be completed. Please try again." }, { status: 500 });
  }
}

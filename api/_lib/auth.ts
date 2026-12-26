import type { NextFunction, Request, Response } from "express";
import { parse as parseCookie } from "cookie";
import { config, isProduction } from "./config";
import { signCookieValue, unsignCookieValue } from "./crypto";
import { getRepo } from "./db";
import { HttpError, unauthorized } from "./errors";
import type { User } from "./types";

export const SESSION_COOKIE = "vaultdrop_session";
const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export function setSessionCookie(res: Response, userId: string) {
  const signed = signCookieValue(userId, config.SESSION_SECRET);
  res.cookie(SESSION_COOKIE, signed, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
    maxAge: SESSION_MAX_AGE_MS,
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, { path: "/", httpOnly: true, sameSite: "lax", secure: isProduction });
}

function readUserId(req: Request): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  const cookies = parseCookie(header);
  const raw = cookies[SESSION_COOKIE];
  if (!raw) return null;
  const userId = unsignCookieValue(raw, config.SESSION_SECRET);
  return userId || null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

/** Require a valid, non-locked session. Sets req.user. */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const userId = readUserId(req);
    if (!userId) return next(unauthorized("Not authenticated.", "not_authenticated"));
    const user = await getRepo().getUserById(userId);
    if (!user) return next(unauthorized("Account no longer exists.", "not_authenticated"));
    if (user.lockedUntil && user.lockedUntil > Date.now()) {
      return next(new HttpError(423, "account_locked", "Too many wrong attempts. Account temporarily locked."));
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/** Load the current user if a session exists, without failing. */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const userId = readUserId(req);
    if (userId) {
      const user = await getRepo().getUserById(userId);
      if (user && !(user.lockedUntil && user.lockedUntil > Date.now())) req.user = user;
    }
    next();
  } catch {
    next();
  }
}

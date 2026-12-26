import type { NextFunction, Request, Response } from "express";

/**
 * Friendly, structured error. The message is safe to show the user; `code`
 * lets the client branch (e.g. show the "wrong password" page). We never leak
 * raw stack traces or internal error strings to clients.
 */
export class HttpError extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (msg: string, code = "bad_request", details?: unknown) =>
  new HttpError(400, code, msg, details);
export const unauthorized = (msg: string, code = "unauthorized") => new HttpError(401, code, msg);
export const forbidden = (msg: string, code = "forbidden") => new HttpError(403, code, msg);
export const notFound = (msg: string, code = "not_found") => new HttpError(404, code, msg);
export const tooMany = (msg: string, code = "rate_limited") => new HttpError(429, code, msg);
export const conflict = (msg: string, code = "conflict") => new HttpError(409, code, msg);

type AsyncFn = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;

/** Wrap async route handlers so thrown/rejected errors reach the error middleware. */
export function asyncHandler(fn: AsyncFn) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/** Central error handler: friendly JSON, never raw internal errors. */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    return;
  }
  // Zod validation errors -> friendly field messages.
  if (err && typeof err === "object" && "issues" in err) {
    const issues = (err as { issues: { path: (string | number)[]; message: string }[] }).issues;
    res.status(400).json({
      error: {
        code: "validation_error",
        message: "Some fields are invalid.",
        details: issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      },
    });
    return;
  }
  const message = err instanceof Error ? err.message : "Unexpected error";
  // Avoid leaking internals; log server-side, return generic client message.
  console.error("[vaultdrop] Unhandled error:", err);
  res.status(500).json({ error: { code: "internal_error", message: "Something went wrong. Please try again." } });
  void message;
}

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: { code: "not_found", message: "Not found." } });
}

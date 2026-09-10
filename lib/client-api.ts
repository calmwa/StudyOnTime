export class APIRequestError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "APIRequestError";
    this.status = status;
  }
}

/** A failed save must never look like a successful interaction. */
export async function requestJSON<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = await response.json().catch(() => null);
  if (!response.ok || body?.success === false) {
    const message = response.status === 401
      ? "Your session has ended. Sign in to continue."
      : typeof body?.error === "string" ? body.error : "The request failed. Please try again.";
    throw new APIRequestError(message, response.status);
  }
  if (body === null) throw new APIRequestError("The server returned an unreadable response. Please try again.", response.status);
  return body as T;
}

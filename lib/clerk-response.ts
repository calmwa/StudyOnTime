/** Resume routing for an identity rewrite, preserving Clerk's signed headers. */
export function resumeSameUrlRewrite(requestUrl: string, response: Response): void {
  if (response.headers.has("location")) return;
  const rewrite = response.headers.get("x-middleware-rewrite");
  if (rewrite && new URL(rewrite, requestUrl).href === new URL(requestUrl).href) {
    response.headers.delete("x-middleware-rewrite");
    response.headers.set("x-middleware-next", "1");
  }
}

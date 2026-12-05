import http from "node:http";
import https from "node:https";
import { config } from "../../common/config/env.config";
import { publicLookup, webhookUrlProblem } from "./webhook.url";

const TIMEOUT_MS = 5000;

export interface DeliveryResult {
  ok: boolean;
  status: number | null;
  error: string | null;
}

/** One HTTP POST. Redirects are not followed (they would bypass the address checks). Never throws. */
export const postWebhook = (target: string, body: string, headers: Record<string, string>): Promise<DeliveryResult> => {
  const allowLocal = !config.app.isProduction;
  const problem = webhookUrlProblem(target, allowLocal);
  if (problem) return Promise.resolve({ ok: false, status: null, error: problem });

  return new Promise((resolve) => {
    const url = new URL(target);
    const transport = url.protocol === "https:" ? https : http;
    const req = transport.request(
      url,
      {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        ...(!allowLocal && { lookup: publicLookup }),
      },
      (res) => {
        res.resume(); // the response body is irrelevant
        const status = res.statusCode ?? 0;
        const ok = status >= 200 && status < 300;
        resolve({ ok, status, error: ok ? null : `Endpoint answered ${status}` });
      },
    );
    req.on("error", (err) =>
      resolve({
        ok: false,
        status: null,
        error: (err.name === "AbortError" ? "Timed out" : err.message).slice(0, 300),
      }),
    );
    req.end(body);
  });
};

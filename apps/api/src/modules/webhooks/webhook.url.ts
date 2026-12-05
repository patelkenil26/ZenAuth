import dns from "node:dns";
import net from "node:net";

/**
 * Webhook URLs are developer-controlled, and OUR server calls them: without these checks anyone could make
 * ZenAuth request internal services (SSRF). Private addresses are refused after DNS resolution, at connect
 * time, so a hostname that changes its answer later (DNS rebinding) is refused too.
 */
const blocked = new net.BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3],
] as const) {
  blocked.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of [["::", 127], ["64:ff9b::", 96], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const) {
  blocked.addSubnet(network, prefix, "ipv6");
}

export const isPrivateAddress = (address: string): boolean =>
  blocked.check(address, net.isIPv6(address) ? "ipv6" : "ipv4");

/** Returns why the URL cannot be used, or null if it can. `allowLocal` is for local development only. */
export const webhookUrlProblem = (value: string, allowLocal: boolean): string | null => {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return "Webhook URL must be a valid URL";
  }
  if (url.username || url.password) return "Webhook URL cannot contain a username or password";
  if (allowLocal) {
    return url.protocol === "https:" || url.protocol === "http:" ? null : "Webhook URL must use http or https";
  }
  if (url.protocol !== "https:") return "Webhook URL must use https";
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || (net.isIP(host) && isPrivateAddress(host))) {
    return "Webhook URL must be publicly reachable";
  }
  return null;
};

type LookupCallback = (err: Error | null, address: string | dns.LookupAddress[], family?: number) => void;

/** `dns.lookup` that fails if the name resolves to a private address. */
export const publicLookup = ((hostname: string, options: dns.LookupOptions, callback: LookupCallback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 4);
    const first = addresses[0];
    if (!first || addresses.some((a) => isPrivateAddress(a.address))) {
      return callback(new Error("Host resolves to a private address"), "", 4);
    }
    if (options.all) return callback(null, addresses);
    callback(null, first.address, first.family);
  });
}) as unknown as net.LookupFunction;

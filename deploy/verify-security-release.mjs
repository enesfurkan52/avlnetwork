const base = "http://127.0.0.1:3000";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const home = await fetch(`${base}/`, {
  headers: { "x-avl-client-ip": "8.8.8.8" },
  redirect: "manual",
});
assert(home.status === 200, `home returned ${home.status}`);
const csp = home.headers.get("content-security-policy") ?? "";
assert(csp.includes("default-src 'self'"), "CSP default-src is missing");
assert(csp.includes("object-src 'none'"), "CSP object-src is missing");
assert(
  csp.includes("frame-ancestors 'none'"),
  "CSP frame-ancestors is missing",
);

const unauthenticated = await fetch(`${base}/api/v1/users/me`, {
  headers: { "x-avl-client-ip": "203.0.113.10" },
});
assert(
  unauthenticated.status === 401,
  `protected endpoint returned ${unauthenticated.status}`,
);

const crossSite = await fetch(`${base}/api/v1/auth/login`, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    origin: "https://attacker.invalid",
    "x-avl-client-ip": "203.0.113.11",
  },
  body: JSON.stringify({
    email: "nobody@example.invalid",
    password: "not-a-password",
  }),
});
assert(
  crossSite.status === 403,
  `cross-site request returned ${crossSite.status}`,
);
assert(
  !crossSite.headers.has("access-control-allow-origin"),
  "cross-site response exposed a CORS allow origin",
);

const oversized = await fetch(`${base}/api/v1/auth/login`, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    origin: "https://aviation-lounge.com",
    "x-avl-client-ip": "203.0.113.12",
  },
  body: JSON.stringify({
    email: "nobody@example.invalid",
    password: "not-a-password",
    padding: "x".repeat(17_000),
  }),
});
assert(oversized.status === 413, `oversized JSON returned ${oversized.status}`);

const policy = await fetch(
  `${base}/api/v1/avlpilot/client-policy?version=1.2.0`,
  { headers: { "x-avl-client-ip": "203.0.113.13" } },
);
assert(policy.status === 200, `client policy returned ${policy.status}`);
const policyBody = await policy.json();
assert(
  typeof policyBody.minimumVersion === "string" &&
    typeof policyBody.latestVersion === "string",
  "client policy is malformed",
);

console.log(
  JSON.stringify({
    home: home.status,
    protectedEndpoint: unauthenticated.status,
    csrf: crossSite.status,
    oversizedJson: oversized.status,
    clientPolicy: `${policyBody.minimumVersion}/${policyBody.latestVersion}`,
    csp: "present",
  }),
);

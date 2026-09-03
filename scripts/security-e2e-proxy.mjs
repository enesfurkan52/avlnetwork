import { readFileSync } from "node:fs";
import { request as createHttpRequest } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { connect as connectTcp } from "node:net";

const bindHost = "127.0.0.1";
const bindPort = Number(process.env.AVL_E2E_PROXY_PORT ?? 3443);
const webPort = Number(process.env.AVL_E2E_WEB_PORT ?? 3000);
const realtimePort = Number(process.env.AVL_E2E_REALTIME_PORT ?? 3001);
const pfxPath = process.env.AVL_E2E_PROXY_PFX;
const pfxPassphrase = process.env.AVL_E2E_PROXY_PFX_PASSWORD;

if (!pfxPath || !pfxPassphrase) {
  throw new Error("The E2E TLS proxy requires a PFX path and passphrase.");
}

const server = createHttpsServer(
  {
    pfx: readFileSync(pfxPath),
    passphrase: pfxPassphrase,
    minVersion: "TLSv1.2",
  },
  (request, response) => {
    const forwarded = createHttpRequest(
      {
        host: bindHost,
        port: webPort,
        method: request.method,
        path: request.url,
        headers: {
          ...request.headers,
          "x-forwarded-proto": "https",
          "x-forwarded-host": request.headers.host ?? `localhost:${bindPort}`,
        },
      },
      (upstreamResponse) => {
        response.writeHead(
          upstreamResponse.statusCode ?? 502,
          upstreamResponse.statusMessage,
          upstreamResponse.headers,
        );
        upstreamResponse.pipe(response);
      },
    );
    forwarded.on("error", () => {
      if (!response.headersSent) response.writeHead(502);
      response.end("E2E upstream unavailable");
    });
    request.pipe(forwarded);
  },
);

server.on("upgrade", (request, socket, head) => {
  if (request.url !== "/ws") {
    socket.destroy();
    return;
  }

  const upstream = connectTcp(realtimePort, bindHost, () => {
    const headerLines = Object.entries(request.headers).flatMap(
      ([name, value]) => {
        if (Array.isArray(value))
          return value.map((entry) => `${name}: ${entry}`);
        return value === undefined ? [] : [`${name}: ${value}`];
      },
    );
    upstream.write(
      `${request.method ?? "GET"} ${request.url} HTTP/${request.httpVersion}\r\n${headerLines.join("\r\n")}\r\n\r\n`,
    );
    if (head.length > 0) upstream.write(head);
    socket.pipe(upstream);
    upstream.pipe(socket);
  });

  const closeBoth = () => {
    if (!socket.destroyed) socket.destroy();
    if (!upstream.destroyed) upstream.destroy();
  };
  upstream.on("error", closeBoth);
  socket.on("error", closeBoth);
});

server.listen(bindPort, bindHost, () => {
  console.log(
    `AVL security E2E TLS proxy listening on https://localhost:${bindPort}`,
  );
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.close(() => process.exit(0)));
}

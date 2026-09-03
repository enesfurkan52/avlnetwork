import type { Page } from "@playwright/test";

import { generateRadarFixture } from "../src/test/fixtures/radar/generate-aircraft";

export async function installNetworkRadarFixture(page: Page): Promise<void> {
  const webSocketUrl = "ws://avl-realtime.fixture/radar";
  await page.route("**/api/v1/network/radar-ticket", (route) =>
    route.fulfill({
      contentType: "application/json",
      status: 200,
      body: JSON.stringify({
        webSocketUrl,
        ticket: "fixture-single-use-ticket-with-32-characters",
        ticketExpiresAtUtc: new Date(Date.now() + 30_000).toISOString(),
        protocolVersion: 1,
      }),
    }),
  );
  await page.routeWebSocket(webSocketUrl, (socket) => {
    let sequence = 2;

    const sendSnapshot = () => {
      const timestamp = new Date().toISOString();
      const aircraft = generateRadarFixture(40).map((item) => ({
        connectionId: item.connectionId,
        networkSessionId: item.networkSessionId,
        pilotId: item.pilotId,
        pilotDisplayName: item.pilotDisplayName,
        callsign: item.callsign,
        aircraftIcao: item.aircraftIcao,
        airlineIcao: item.airlineIcao,
        registration: item.registration,
        departureIcao: item.departureIcao,
        destinationIcao: item.destinationIcao,
        alternateIcao: item.alternateIcao,
        flightPlanId: item.flightPlanId,
        flightPlanRoute: item.flightPlanRoute,
        simulator: item.simulator === "MSFS 2020" ? "MSFS2020" : "MSFS2024",
        onlineSince: item.onlineSince,
        connectionStatus: "connected",
        lastUpdateTimestamp: timestamp,
        position: {
          latitude: item.position.latitude,
          longitude: item.position.longitude,
          altitudeFeet: item.position.pressureAltitude,
          groundSpeedKts: item.position.groundSpeed,
          trueAirspeedKts: item.position.trueAirspeed,
          headingDeg: item.position.heading,
          pitchDeg: item.position.pitch,
          bankDeg: item.position.bank,
          verticalSpeedFpm: item.position.verticalSpeed,
          onGround: item.position.onGround,
        },
        aircraftState: null,
        radioState: null,
      }));
      socket.send(
        JSON.stringify({
          protocolVersion: 1,
          messageType: "nearby_aircraft_snapshot",
          sessionId: null,
          sequence,
          timestamp,
          payload: { aircraft },
        }),
      );
      sequence += 1;
    };

    socket.onMessage((message) => {
      const envelope = JSON.parse(String(message)) as { messageType?: string };
      if (envelope.messageType !== "authenticate") return;
      sendSnapshot();
    });
  });
}

export async function installUnavailableNetworkRadarFixture(
  page: Page,
): Promise<void> {
  const webSocketUrl = "ws://avl-realtime-unavailable.fixture/radar";
  await page.route("**/api/v1/network/radar-ticket", (route) =>
    route.fulfill({
      contentType: "application/json",
      status: 200,
      body: JSON.stringify({
        webSocketUrl,
        ticket: "fixture-unavailable-ticket-with-32-characters",
        ticketExpiresAtUtc: new Date(Date.now() + 30_000).toISOString(),
        protocolVersion: 1,
      }),
    }),
  );
  await page.routeWebSocket(webSocketUrl, (socket) =>
    socket.close({ code: 1013, reason: "Realtime service unavailable" }),
  );
}

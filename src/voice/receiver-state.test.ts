import { describe, expect, it } from "vitest";

import { ReceiverStateIndex } from "./receiver-state";

describe("voice receiver state", () => {
  it("keeps another speaker active when one transmission ends", () => {
    const index = new ReceiverStateIndex();
    index.update({
      txId: "tx-a",
      callsign: "AVL101",
      channel: 122800,
      routes: [{ receiverVoiceId: "receiver", quality: 0.8, distanceNm: 12 }],
    });
    index.update({
      txId: "tx-b",
      callsign: "AVL102",
      channel: 122800,
      routes: [{ receiverVoiceId: "receiver", quality: 0.7, distanceNm: 18 }],
    });

    expect(index.snapshot("receiver")).toMatchObject({
      receiving: true,
      channels: [122800],
      collisionChannels: [122800],
    });
    index.end("tx-a");
    expect(index.snapshot("receiver")).toMatchObject({
      receiving: true,
      collisionChannels: [],
      speakers: [{ txId: "tx-b" }],
    });
  });

  it("limits speaker metadata to the router four-way mix per channel", () => {
    const index = new ReceiverStateIndex();
    for (let value = 0; value < 6; value++) {
      index.update({
        txId: `tx-${value}`,
        callsign: `AVL10${value}`,
        channel: 118005,
        routes: [
          {
            receiverVoiceId: "receiver",
            quality: value / 10,
            distanceNm: 20 - value,
          },
        ],
      });
    }

    const snapshot = index.snapshot("receiver");
    expect(snapshot.speakers).toHaveLength(4);
    expect(snapshot.speakers.map((speaker) => speaker.txId)).toEqual([
      "tx-5",
      "tx-4",
      "tx-3",
      "tx-2",
    ]);
  });

  it("keeps different receive channels independent", () => {
    const index = new ReceiverStateIndex();
    index.update({
      txId: "com1",
      callsign: "AVL201",
      channel: 121500,
      routes: [{ receiverVoiceId: "receiver", quality: 0.9, distanceNm: 5 }],
    });
    index.update({
      txId: "com2",
      callsign: "AVL202",
      channel: 122800,
      routes: [{ receiverVoiceId: "receiver", quality: 0.4, distanceNm: 35 }],
    });

    expect(index.snapshot("receiver")).toMatchObject({
      channels: [121500, 122800],
      collisionChannels: [],
    });
  });
});

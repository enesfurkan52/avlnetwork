export interface ReceiverRouteState {
  receiverVoiceId: string;
  quality: number;
  distanceNm: number;
}

export interface ReceiverTransmissionUpdate {
  txId: string;
  callsign: string;
  channel: number;
  routes: ReceiverRouteState[];
}

export interface ReceiverSpeakerState {
  txId: string;
  callsign: string;
  channel: number;
  quality: number;
  distanceNm: number;
}

export interface ReceiverSnapshot {
  receiving: boolean;
  channels: number[];
  collisionChannels: number[];
  speakers: ReceiverSpeakerState[];
}

const maximumMixedSpeakersPerChannel = 4;

export class ReceiverStateIndex {
  readonly #transmissions = new Map<string, ReceiverTransmissionUpdate>();

  update(update: ReceiverTransmissionUpdate): void {
    this.#transmissions.set(update.txId, {
      ...update,
      routes: update.routes.map((route) => ({ ...route })),
    });
  }

  end(txId: string): void {
    this.#transmissions.delete(txId);
  }

  snapshot(receiverVoiceId: string): ReceiverSnapshot {
    const byChannel = new Map<number, ReceiverSpeakerState[]>();
    for (const transmission of this.#transmissions.values()) {
      const route = transmission.routes.find(
        (candidate) => candidate.receiverVoiceId === receiverVoiceId,
      );
      if (!route) continue;
      const speakers = byChannel.get(transmission.channel) ?? [];
      speakers.push({
        txId: transmission.txId,
        callsign: transmission.callsign,
        channel: transmission.channel,
        quality: route.quality,
        distanceNm: route.distanceNm,
      });
      byChannel.set(transmission.channel, speakers);
    }

    const speakers = [...byChannel.values()]
      .flatMap((channelSpeakers) =>
        channelSpeakers
          .sort(
            (left, right) =>
              right.quality - left.quality ||
              left.txId.localeCompare(right.txId),
          )
          .slice(0, maximumMixedSpeakersPerChannel),
      )
      .sort(
        (left, right) =>
          left.channel - right.channel ||
          right.quality - left.quality ||
          left.txId.localeCompare(right.txId),
      );
    const channels = [...byChannel.keys()].sort((left, right) => left - right);
    const collisionChannels = channels.filter(
      (channel) => (byChannel.get(channel)?.length ?? 0) > 1,
    );
    return {
      receiving: speakers.length > 0,
      channels,
      collisionChannels,
      speakers,
    };
  }
}

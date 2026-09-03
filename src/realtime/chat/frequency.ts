import {
  frequencyMhzToKhz,
  type RadioStatePayload,
  type TransmitRadio,
} from "../protocol";

export function resolveTransmitFrequencyKhz(
  radio: RadioStatePayload | null | undefined,
):
  | { ok: true; frequencyKhz: number; transmitRadio: TransmitRadio }
  | { ok: false; code: string; detail: string } {
  if (!radio) {
    return {
      ok: false,
      code: "RADIO_STATE_INCOMPLETE",
      detail: "Radio state has not been reported yet.",
    };
  }
  if (
    radio.com1Receive === undefined ||
    radio.com2Receive === undefined ||
    radio.transmitRadio === undefined
  ) {
    return {
      ok: false,
      code: "RADIO_STATE_INCOMPLETE",
      detail: "COM receive and transmit selection are required for chat.",
    };
  }
  if (radio.transmitRadio === "none") {
    return {
      ok: false,
      code: "NO_TRANSMIT_RADIO",
      detail: "Select COM1 or COM2 to transmit before sending frequency chat.",
    };
  }
  const mhz =
    radio.transmitRadio === "com1" ? radio.com1ActiveMhz : radio.com2ActiveMhz;
  return {
    ok: true,
    frequencyKhz: frequencyMhzToKhz(mhz),
    transmitRadio: radio.transmitRadio,
  };
}

/** Frequencies this pilot is actively receiving (for index membership). */
export function receivingFrequencyKhzList(
  radio: RadioStatePayload | null | undefined,
): number[] {
  if (!radio) return [];
  const frequencies = new Set<number>();
  if (radio.com1Receive === true) {
    frequencies.add(frequencyMhzToKhz(radio.com1ActiveMhz));
  }
  if (radio.com2Receive === true) {
    frequencies.add(frequencyMhzToKhz(radio.com2ActiveMhz));
  }
  // Legacy clients without RX flags: treat both active COMs as receive.
  if (radio.com1Receive === undefined && radio.com2Receive === undefined) {
    frequencies.add(frequencyMhzToKhz(radio.com1ActiveMhz));
    frequencies.add(frequencyMhzToKhz(radio.com2ActiveMhz));
  }
  return [...frequencies];
}

export function canReceiveFrequency(
  radio: RadioStatePayload | null | undefined,
  frequencyKhz: number,
): boolean {
  if (!radio) return false;
  if (
    radio.com1Receive === true &&
    frequencyMhzToKhz(radio.com1ActiveMhz) === frequencyKhz
  ) {
    return true;
  }
  if (
    radio.com2Receive === true &&
    frequencyMhzToKhz(radio.com2ActiveMhz) === frequencyKhz
  ) {
    return true;
  }
  // Legacy: either active COM matches.
  if (radio.com1Receive === undefined && radio.com2Receive === undefined) {
    return (
      frequencyMhzToKhz(radio.com1ActiveMhz) === frequencyKhz ||
      frequencyMhzToKhz(radio.com2ActiveMhz) === frequencyKhz
    );
  }
  return false;
}

export function normalizeChatText(text: string): string {
  return text.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

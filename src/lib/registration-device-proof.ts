export interface RegistrationProofBinding {
  challengeId: string;
  nonce: string;
  email: string;
  realName: string;
  countryCode: string;
  preferredSimulator: string;
  acceptRules: boolean;
}

export function registrationProofMessage(
  value: RegistrationProofBinding,
): string {
  return JSON.stringify({
    version: 1,
    purpose: "avl-network-registration-device-proof",
    challengeId: value.challengeId,
    nonce: value.nonce,
    email: value.email.trim().normalize("NFKC").toLocaleLowerCase("en-US"),
    realName: value.realName.trim().normalize("NFKC"),
    countryCode: value.countryCode.trim().toUpperCase(),
    preferredSimulator: value.preferredSimulator,
    acceptRules: value.acceptRules,
  });
}

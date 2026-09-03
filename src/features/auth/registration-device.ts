import type { RegisterRequest, RegistrationChallengeDto } from "@/contracts";
import { registrationProofMessage } from "@/lib/registration-device-proof";

const DATABASE_NAME = "avl-network-device-trust";
const STORE_NAME = "keys";
const KEY_ID = "registration-p256-v1";

function base64Url(value: ArrayBuffer): string {
  const bytes = new Uint8Array(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB unavailable."));
  });
}

async function getOrCreateDeviceKey(): Promise<CryptoKeyPair> {
  const database = await openDatabase();
  try {
    const existing = await new Promise<CryptoKeyPair | undefined>(
      (resolve, reject) => {
        const request = database
          .transaction(STORE_NAME)
          .objectStore(STORE_NAME)
          .get(KEY_ID);
        request.onsuccess = () =>
          resolve(request.result as CryptoKeyPair | undefined);
        request.onerror = () => reject(request.error);
      },
    );
    if (existing?.privateKey && existing.publicKey) return existing;
    const pair = (await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign", "verify"],
    )) as CryptoKeyPair;
    if (pair.privateKey.extractable)
      throw new Error("Device private key is extractable.");
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, "readwrite");
      transaction.objectStore(STORE_NAME).put(pair, KEY_ID);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
    return pair;
  } finally {
    database.close();
  }
}

export async function withRegistrationDeviceProof(
  request: RegisterRequest,
): Promise<RegisterRequest> {
  if (!globalThis.crypto?.subtle || !globalThis.indexedDB) return request;
  try {
    const response = await fetch("/api/v1/auth/registration/challenge", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
    });
    if (!response.ok) return request;
    const challenge = (await response.json()) as RegistrationChallengeDto;
    const pair = await getOrCreateDeviceKey();
    const publicKey = (await crypto.subtle.exportKey(
      "jwk",
      pair.publicKey,
    )) as {
      kty?: string;
      crv?: string;
      x?: string;
      y?: string;
    };
    if (
      publicKey.kty !== "EC" ||
      publicKey.crv !== "P-256" ||
      !publicKey.x ||
      !publicKey.y
    ) {
      return request;
    }
    const message = registrationProofMessage({
      challengeId: challenge.challengeId,
      nonce: challenge.nonce,
      ...request,
    });
    const signature = await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      pair.privateKey,
      new TextEncoder().encode(message),
    );
    return {
      ...request,
      deviceProof: {
        challengeId: challenge.challengeId,
        nonce: challenge.nonce,
        publicKey: {
          kty: "EC",
          crv: "P-256",
          x: publicKey.x,
          y: publicKey.y,
        },
        signature: base64Url(signature),
      },
    };
  } catch {
    // Device trust is deliberately optional. Unsupported privacy modes and
    // browsers continue with a low-weight risk signal instead of a hard block.
    return request;
  }
}

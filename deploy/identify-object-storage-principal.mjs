import { createHash, createHmac } from "node:crypto";

import { SignatureV4 } from "@smithy/signature-v4";

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

class NodeSha256 {
  constructor(secret) {
    this.hash = secret
      ? createHmac("sha256", Buffer.from(secret))
      : createHash("sha256");
  }

  update(data) {
    this.hash.update(data);
  }

  async digest() {
    return this.hash.digest();
  }
}

const signer = new SignatureV4({
  credentials: {
    accessKeyId: required("OBJECT_STORAGE_ACCESS_KEY_ID"),
    secretAccessKey: required("OBJECT_STORAGE_SECRET_ACCESS_KEY"),
  },
  region: "us-east-1",
  service: "sts",
  sha256: NodeSha256,
});
const body = "Action=GetCallerIdentity&Version=2011-06-15";
const request = await signer.sign({
  method: "POST",
  protocol: "https:",
  hostname: "sts.amazonaws.com",
  path: "/",
  headers: {
    host: "sts.amazonaws.com",
    "content-type": "application/x-www-form-urlencoded; charset=utf-8",
  },
  body,
});
const response = await fetch("https://sts.amazonaws.com/", {
  method: request.method,
  headers: request.headers,
  body,
});
const xml = await response.text();
if (!response.ok)
  throw new Error(`STS identity lookup failed with HTTP ${response.status}.`);
const arn = xml.match(/<Arn>([^<]+)<\/Arn>/)?.[1];
const account = xml.match(/<Account>([^<]+)<\/Account>/)?.[1];
if (!arn || !account)
  throw new Error("STS response did not include identity metadata.");

console.log(`object_storage_principal=${arn} account=${account}`);

import "server-only";

import { PublishCommand, SNSClient } from "@aws-sdk/client-sns";

import { getServerEnvironment } from "./env";
import { HttpProblem } from "./http";

export async function publishSecurityAlert(input: {
  subject: string;
  event: string;
  metadata: Record<string, string | number | boolean | null>;
}) {
  const environment = getServerEnvironment();
  if (!environment.securityAlertsSnsTopicArn)
    throw new HttpProblem(
      503,
      "Security alerting unavailable",
      "The protected operation cannot proceed without security alerting.",
    );
  if (
    !environment.objectStorageAccessKeyId ||
    !environment.objectStorageSecretAccessKey ||
    !environment.objectStorageRegion
  )
    throw new HttpProblem(
      503,
      "Security alerting unavailable",
      "The protected operation cannot safely authenticate to security alerting.",
    );
  const client = new SNSClient({
    region:
      environment.securityAlertsSnsTopicArn.split(":")[3] ??
      environment.objectStorageRegion,
    credentials: {
      accessKeyId: environment.objectStorageAccessKeyId,
      secretAccessKey: environment.objectStorageSecretAccessKey,
    },
  });
  await client.send(
    new PublishCommand({
      TopicArn: environment.securityAlertsSnsTopicArn,
      Subject: input.subject.slice(0, 100),
      Message: JSON.stringify({
        version: 1,
        event: input.event,
        occurredAt: new Date().toISOString(),
        metadata: input.metadata,
      }),
    }),
  );
}

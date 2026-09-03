CREATE TABLE "PilotDmConversation" (
  "id" UUID NOT NULL,
  "participantKey" VARCHAR(65) NOT NULL,
  "lastMessageAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "PilotDmConversation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PilotDmConversation_participantKey_key"
  ON "PilotDmConversation"("participantKey");
CREATE INDEX "PilotDmConversation_lastMessageAt_id_idx"
  ON "PilotDmConversation"("lastMessageAt", "id");

CREATE TABLE "PilotDmParticipant" (
  "conversationId" UUID NOT NULL,
  "userId" VARCHAR(32) NOT NULL,
  "pilotId" VARCHAR(32) NOT NULL,
  "displayName" VARCHAR(40) NOT NULL,
  "lastCallsign" VARCHAR(10) NOT NULL,
  "lastReadAt" TIMESTAMPTZ(3),
  "joinedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PilotDmParticipant_pkey" PRIMARY KEY ("conversationId", "userId"),
  CONSTRAINT "PilotDmParticipant_conversationId_fkey"
    FOREIGN KEY ("conversationId") REFERENCES "PilotDmConversation"("id") ON DELETE CASCADE,
  CONSTRAINT "PilotDmParticipant_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE
);
CREATE INDEX "PilotDmParticipant_userId_conversationId_idx"
  ON "PilotDmParticipant"("userId", "conversationId");

CREATE TABLE "PilotDmMessage" (
  "id" UUID NOT NULL,
  "conversationId" UUID NOT NULL,
  "senderUserId" VARCHAR(32) NOT NULL,
  "clientMessageId" UUID NOT NULL,
  "senderCallsign" VARCHAR(10) NOT NULL,
  "text" VARCHAR(1120) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PilotDmMessage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PilotDmMessage_conversationId_fkey"
    FOREIGN KEY ("conversationId") REFERENCES "PilotDmConversation"("id") ON DELETE CASCADE,
  CONSTRAINT "PilotDmMessage_senderUserId_fkey"
    FOREIGN KEY ("senderUserId") REFERENCES "User"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "PilotDmMessage_senderUserId_clientMessageId_key"
  ON "PilotDmMessage"("senderUserId", "clientMessageId");
CREATE INDEX "PilotDmMessage_conversationId_createdAt_id_idx"
  ON "PilotDmMessage"("conversationId", "createdAt", "id");
CREATE INDEX "PilotDmMessage_createdAt_id_idx"
  ON "PilotDmMessage"("createdAt", "id");

CREATE TABLE "PilotChatBlock" (
  "blockerUserId" VARCHAR(32) NOT NULL,
  "blockedUserId" VARCHAR(32) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PilotChatBlock_pkey" PRIMARY KEY ("blockerUserId", "blockedUserId"),
  CONSTRAINT "PilotChatBlock_blockerUserId_fkey"
    FOREIGN KEY ("blockerUserId") REFERENCES "User"("id") ON DELETE CASCADE,
  CONSTRAINT "PilotChatBlock_blockedUserId_fkey"
    FOREIGN KEY ("blockedUserId") REFERENCES "User"("id") ON DELETE CASCADE,
  CONSTRAINT "PilotChatBlock_no_self_block" CHECK ("blockerUserId" <> "blockedUserId")
);
CREATE INDEX "PilotChatBlock_blockedUserId_blockerUserId_idx"
  ON "PilotChatBlock"("blockedUserId", "blockerUserId");

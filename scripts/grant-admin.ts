import { AccountStatus, UserRole } from "../src/generated/prisma/client";
import { createScriptDatabase } from "./database";

function argument(name: string) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function grant() {
  const emailInput = argument("--email");
  const confirmation = argument("--confirm");
  if (!emailInput || confirmation !== "GRANT_STAFF_ADMIN") {
    throw new Error(
      "Usage: grant-admin --email user@example.com --confirm GRANT_STAFF_ADMIN",
    );
  }
  const email = emailInput.trim().normalize("NFKC").toLocaleLowerCase("en-US");
  const database = createScriptDatabase();
  await database.$transaction(async (transaction) => {
    const user = await transaction.user.findUnique({ where: { email } });
    if (
      !user ||
      user.status !== AccountStatus.ACTIVE ||
      !user.emailVerifiedAt ||
      user.deletedAt
    )
      throw new Error("The target must be an active, verified user.");
    if (user.role === UserRole.STAFF_ADMIN) return;
    await transaction.user.update({
      where: { id: user.id },
      data: { role: UserRole.STAFF_ADMIN },
    });
    await transaction.auditLog.create({
      data: {
        userId: user.id,
        event: "STAFF_ADMIN_GRANTED",
        outcome: "SUCCESS",
        metadata: { confirmation: "GRANT_STAFF_ADMIN" },
      },
    });
  });
  await database.$disconnect();
  console.log(`STAFF_ADMIN granted to ${email}.`);
}

grant().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

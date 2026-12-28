import { prisma } from "../lib/prisma";
import { emailAddress, issueReset } from "../lib/credentials";
async function main() {
  if (!process.stdout.isTTY || !process.argv.includes("--verified"))
    throw new Error(
      "Verify the player through an established private channel. Run npm run recover -- email --verified in a private terminal.",
    );
  const email = emailAddress(process.argv[2]);
  const user = await prisma.user.findUniqueOrThrow({
    where: { email },
    select: { id: true, sessionVersion: true },
  });
  console.log(
    "Private recovery code (30 minutes)",
    await issueReset(user.id, user.sessionVersion),
  );
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

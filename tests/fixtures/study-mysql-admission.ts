// Separate process/client: exercises database locks across app instances.
const database = new URL(process.env.DATABASE_URL!);
if (process.env.RUN_STUDY_MYSQL_TESTS !== "1" || database.hostname !== "127.0.0.1" || database.pathname !== "/study_budget_test") throw new Error("Disposable database required");
async function main() {
  const { beginStudyUsage } = await import("../../lib/study-usage");
  const { prisma } = await import("../../lib/prisma");
  try {
    const id = await beginStudyUsage(process.argv[2], "answer", "openai", "fixture", { texts: ["question"], maxOutputTokens: 100 });
    process.stdout.write(JSON.stringify({ id }));
  } catch (error) {
    const { StudyCostLimitError } = await import("../../lib/study-cost");
    const { StudyUsageLimitError } = await import("../../lib/study-usage");
    if (error instanceof StudyCostLimitError || error instanceof StudyUsageLimitError) process.stdout.write(JSON.stringify({ denied: true }));
    else throw error;
  } finally { await prisma.$disconnect(); }
}
void main();

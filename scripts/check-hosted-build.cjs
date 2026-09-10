// Vercel's production build must not accidentally publish development settings.
if (process.env.VERCEL_ENV === "production") {
  const { validateDeployment } = require("./check-deployment.cjs");
  const failures = validateDeployment(process.env);
  if (failures.length) {
    console.error("Production build configuration is incomplete:\n" + failures.map(f => `- ${f}`).join("\n"));
    process.exit(1);
  }
}

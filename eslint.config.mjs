import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
export default defineConfig([
  ...nextVitals,
  // React Compiler is not enabled in this React 18 app. Surface its migration
  // diagnostics as warnings while retaining correctness rules as errors.
  { files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}"], rules: {
    "react-hooks/immutability": "warn",
    "react-hooks/purity": "warn",
    "react-hooks/set-state-in-effect": "warn",
  } },
  globalIgnores([".local-test/**", "studyontime/**", "test-results/**", "playwright-report/**", ".next/**", ".next-local-demo/**", ".next-local-browser/**", "out/**", "build/**", "next-env.d.ts", "uploads/**", ".mysql-data/**"]),
]);

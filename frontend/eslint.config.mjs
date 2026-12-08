import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    "**/.next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "test_e2e_api.js",
    "test_routes.js",
    "test_tokens_api.js",
    "scripts/**",
  ]),
  // Ported from the incubation-token-system project: loosely typed in places, and it uses plain apostrophes in copy.
  {
    files: [
      "lib/server/tokens/**",
      "lib/tokens/**",
      "components/tokens/**",
      "app/(dashboard)/food/**",
      "app/food-mobile-scan/**",
      "app/api/tokens/**",
    ],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "react/no-unescaped-entities": "off",
    },
  },
]);

export default eslintConfig;

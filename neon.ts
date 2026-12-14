import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  auth: false,
  functions: {
    api: {
      name: "register api",
      source: "backend/index.ts",
      env: {
        ADMIN_USERNAME: { value: process.env.ADMIN_USERNAME, required: true },
        ADMIN_PASSWORD_HASH: {
          value: process.env.ADMIN_PASSWORD_HASH,
          required: false,
        },
        ADMIN_SESSION_SECRET: {
          value: process.env.ADMIN_SESSION_SECRET,
          required: true,
        },
        ORIGIN_SECRET: { value: process.env.ORIGIN_SECRET, required: true },
        ALLOWED_ORIGINS: "https://salonvarzeshi.github.io",
      },
    },
  },
  branch: (branch) => {
    if (branch.isDefault) {
      return {};
    }
    if (!branch.exists) {
      return { ttl: "7d" };
    }
    return {};
  },
});

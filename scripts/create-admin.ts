import dotenv from "dotenv";
import { execFileSync } from "node:child_process";
import readline from "node:readline";

dotenv.config({ path: ".env.local" });
dotenv.config();

const authBaseUrl = process.env.NEON_AUTH_BASE_URL;
if (!authBaseUrl) {
  console.error("Error: NEON_AUTH_BASE_URL is missing in .env.local");
  process.exit(1);
}

function resolveNeonBin(): string {
  if (process.platform === "win32") {
    return `${process.env.APPDATA}\\npm\\neon.cmd`;
  }
  return "neon";
}

function runNeon(args: string[]): string {
  const bin = resolveNeonBin();
  return execFileSync(bin, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    shell: process.platform === "win32",
  });
}

function askQuestion(rl: readline.Interface, prompt: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(prompt, (answer) => resolve(answer.trim()));
  });
}

function askPassword(prompt: string): Promise<string> {
  return new Promise((resolve) => {
    process.stdout.write(prompt);
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;
    if (stdin.isTTY) {
      stdin.setRawMode(true);
    }
    stdin.resume();
    stdin.setEncoding("utf8");

    let password = "";
    const onData = (ch: string) => {
      if (ch === "\r" || ch === "\n" || ch === "\u0004") {
        if (stdin.isTTY) {
          stdin.setRawMode(Boolean(wasRaw));
        }
        stdin.pause();
        stdin.removeListener("data", onData);
        process.stdout.write("\n");
        resolve(password);
      } else if (ch === "\u0003") {
        process.stdout.write("\n");
        process.exit(1);
      } else if (ch === "\u007f" || ch === "\b") {
        if (password.length > 0) {
          password = password.slice(0, -1);
          process.stdout.write("\b \b");
        }
      } else {
        password += ch;
        process.stdout.write("*");
      }
    };
    stdin.on("data", onData);
  });
}

async function main() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  let email = "";
  let name = "";
  let password = "";

  try {
    email = await askQuestion(rl, "Admin Email: ");
    if (!email || !email.includes("@")) {
      throw new Error("Please enter a valid email address.");
    }
    name = (await askQuestion(rl, "Admin Display Name (default: Admin): ")) || "Admin";
  } finally {
    rl.close();
  }

  password = await askPassword("Admin Password (min 8 characters): ");
  if (password.length < 8) {
    throw new Error("Password must be at least 8 characters long.");
  }

  console.log("Temporarily allowing sign-up to provision admin account...");
  runNeon([
    "neon-auth",
    "config",
    "email-password",
    "update",
    "--disable-sign-up",
    "false",
  ]);

  try {
    const res = await fetch(`${authBaseUrl}/sign-up/email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:3000",
      },
      body: JSON.stringify({ email, name, password }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      user?: { id?: string; email?: string };
      message?: string;
      code?: string;
    };

    if (!res.ok || !data.user?.id) {
      throw new Error(
        `Failed to create user (${res.status}): ${data.message || data.code || "Unknown error"}`,
      );
    }

    const userId = data.user.id;
    if (!/^[a-zA-Z0-9_-]+$/.test(userId)) {
      throw new Error("Received invalid user ID format from Neon Auth.");
    }
    console.log(`User created (${userId}). Assigning 'admin' role...`);
    runNeon(["neon-auth", "user", "set-role", userId, "--roles", "admin"]);

    console.log("Admin user provisioned successfully.");
  } finally {
    console.log("Locking down public sign-ups...");
    runNeon([
      "neon-auth",
      "config",
      "email-password",
      "update",
      "--disable-sign-up",
      "true",
    ]);
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : "Failed to create admin");
  process.exit(1);
});

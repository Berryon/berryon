import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { applyDevS3Defaults } from "../../api/src/lib/dev-s3-defaults.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../../api/.env") });
applyDevS3Defaults();

for (const key of [
  "OPENAI_BASE_URL",
  "ANTHROPIC_BASE_URL",
  "DEEPSEEK_BASE_URL",
  "APIMART_BASE_URL",
  "ANTHROPIC_MODEL",
  "DEEPSEEK_MODEL",
  "OPENAI_API_KEY",
  "ANTHROPIC_API_KEY",
  "DEEPSEEK_API_KEY",
  "APIMART_API_KEY",
  "FAL_KEY",
]) {
  if (process.env[key]?.trim() === "") {
    delete process.env[key];
  }
}

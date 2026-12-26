import { readFileSync } from "node:fs";
import { join } from "node:path";
import { queryClient } from "./index";

async function main() {
  const sqlText = readFileSync(join(process.cwd(), "src/db/immutability.sql"), "utf8");
  await queryClient.unsafe(sqlText);
  console.log("✅ gate_logs is now append-only (UPDATE/DELETE blocked).");
  await queryClient.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

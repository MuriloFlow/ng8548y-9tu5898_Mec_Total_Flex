import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "ssh2";

const password = process.env.SSH_PASSWORD;
if (!password) {
  console.error("Defina SSH_PASSWORD.");
  process.exit(1);
}

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sqlPath = path.join(root, "SQL_MIGRATION_totalflex1_user.sql");
const sql = fs.readFileSync(sqlPath, "utf8");

function exec(conn, command, stdin) {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    conn.exec(command, (err, stream) => {
      if (err) {
        reject(err);
        return;
      }
      if (stdin) {
        stream.write(stdin);
        stream.end();
      }
      stream.on("close", (code) => {
        if (code !== 0) reject(new Error(`exit ${code}: ${stderr || stdout}`));
        else resolve(stdout);
      });
      stream.on("data", (data) => {
        stdout += data.toString();
      });
      stream.stderr.on("data", (data) => {
        stderr += data.toString();
      });
    });
  });
}

const conn = new Client();

conn
  .on("ready", async () => {
    try {
      console.log("Conectado à VPS.");
      const names = await exec(
        conn,
        "docker ps --format '{{.Names}}' | grep -Ei 'db|postgres|supabase' || true",
      );
      const candidates = names
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);

      if (!candidates.length) {
        const all = await exec(conn, "docker ps --format '{{.Names}}'");
        throw new Error(`Nenhum container DB óbvio. Containers: ${all.trim()}`);
      }

      console.log("Containers DB:", candidates.join(", "));

      const dbContainer =
        candidates.find((n) => /supabase-db|supabase_db|_db$/i.test(n)) ??
        candidates.find((n) => /db|postgres/i.test(n)) ??
        candidates[0];

      const targetDb = await exec(
        conn,
        `docker exec -i ${dbContainer} psql -U postgres -d postgres -t -A -c "select datname from pg_database where datname='mecanica_total_flex';"`,
      ).then((s) => s.trim());

      if (!targetDb) throw new Error("Banco mecanica_total_flex não encontrado na VPS.");

      console.log("Banco alvo:", targetDb);

      const users = ["postgres", "supabase_admin"];
      let lastError = "";
      for (const user of users) {
        const cmd = `docker exec -i ${dbContainer} psql -U ${user} -d ${targetDb} -v ON_ERROR_STOP=1`;
        try {
          const result = await exec(conn, cmd, sql);
          console.log(`OK (${dbContainer}, user=${user}):\n${result}`);
          conn.end();
          return;
        } catch (error) {
          lastError = error instanceof Error ? error.message : String(error);
          console.log(`Tentativa ${user} falhou: ${lastError.slice(0, 200)}`);
        }
      }

      const tables = await exec(
        conn,
        `docker exec -i ${dbContainer} psql -U postgres -d postgres -t -c "select tablename from pg_tables where schemaname='public' and tablename in ('app_users','employees','company') order by 1;"`,
      );
      console.log("Tabelas public:", tables.trim() || "(vazio)");
      throw new Error(lastError || "psql falhou");
    } catch (error) {
      console.error(error instanceof Error ? error.message : error);
      conn.end();
      process.exit(1);
    }
  })
  .on("error", (error) => {
    console.error("SSH:", error.message);
    process.exit(1);
  })
  .connect({
    host: "2.25.237.179",
    port: 22,
    username: "root",
    password,
    readyTimeout: 25000,
  });
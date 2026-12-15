/**
 * Atualiza o app Next na VPS (git pull + build + restart).
 * Uso: SSH_PASSWORD=... node scripts/vps-deploy-app.mjs
 */
import { Client } from "ssh2";

const host = process.env.SSH_HOST ?? "2.25.237.179";
const password = process.env.SSH_PASSWORD;
const repo =
  process.env.VPS_APP_DIR ??
  "/root/ng8548y-9tu5898_Mec_Total_Flex";

if (!password) {
  console.error("Defina SSH_PASSWORD.");
  process.exit(1);
}

function exec(conn, command) {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    conn.exec(command, (err, stream) => {
      if (err) return reject(err);
      stream.on("close", (code) => {
        if (code !== 0) reject(new Error(stderr || stdout || `exit ${code}`));
        else resolve(stdout);
      });
      stream.on("data", (d) => {
        stdout += d;
        process.stdout.write(d);
      });
      stream.stderr.on("data", (d) => {
        stderr += d;
        process.stderr.write(d);
      });
    });
  });
}

const conn = new Client();
conn
  .on("ready", async () => {
    try {
      const find = await exec(
        conn,
        "test -f " +
          repo +
          "/package.json && echo " +
          repo +
          " || (find /root /var/www /opt -maxdepth 3 -name package.json -path '*Mec*' 2>/dev/null | head -3)",
      );
      const appDir = find.trim().split("\n")[0];
      if (!appDir || !appDir.includes("package.json") && !appDir.startsWith("/")) {
        throw new Error("Diretório do app não encontrado: " + find);
      }
      const dir = appDir.endsWith("package.json") ? appDir.replace(/\/package.json$/, "") : appDir;

      console.log("\n>>> App dir:", dir, "\n");

      await exec(
        conn,
        `cd "${dir}" && git fetch origin main && git reset --hard origin/main && npm ci && npm run build`,
      );

      const restart = await exec(
        conn,
        `docker ps --format '{{.Names}}' | grep -Ei 'next|total|flex|mecanica|node' | head -5; pm2 list 2>/dev/null | head -10 || true`,
      );

      if (restart.toLowerCase().includes("total") || restart.toLowerCase().includes("flex")) {
        const name = restart
          .split("\n")
          .find((line) => /total|flex|mecanica|next/i.test(line) && !line.includes("grep"))
          ?.trim()
          ?.split(/\s+/)[0];
        if (name && !name.includes("│")) {
          await exec(conn, `docker restart ${name} 2>/dev/null || pm2 restart ${name} 2>/dev/null || true`);
        }
      }

      await exec(
        conn,
        `cd "${dir}" && (pm2 restart all 2>/dev/null || docker compose up -d --build 2>/dev/null || docker-compose up -d --build 2>/dev/null || echo 'Build ok — reinicie o processo Next manualmente se necessário.')`,
      );

      console.log("\nDeploy concluído.\n");
    } finally {
      conn.end();
    }
  })
  .connect({ host, username: "root", password, port: 22, readyTimeout: 30000 });
import { Client } from "ssh2";

const password = process.env.SSH_PASSWORD;
if (!password) process.exit(1);

function exec(conn, command, stdin) {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    conn.exec(command, (err, stream) => {
      if (err) return reject(err);
      if (stdin) {
        stream.write(stdin);
        stream.end();
      }
      stream.on("close", (code) => {
        if (code !== 0) reject(new Error(stderr || stdout));
        else resolve(stdout);
      });
      stream.on("data", (d) => {
        stdout += d.toString();
      });
      stream.stderr.on("data", (d) => {
        stderr += d.toString();
      });
    });
  });
}

const conn = new Client();
conn
  .on("ready", async () => {
    const db = "supabase-db";
  const queries = [
    "select datname from pg_database where datistemplate = false order by 1;",
    "\\c postgres\\n select tablename from pg_tables where schemaname='public' order by 1 limit 40;",
  ];
    try {
      const dbs = await exec(conn, `docker exec -i ${db} psql -U postgres -d postgres -t -A -c "select datname from pg_database where datistemplate = false order by 1;"`);
      console.log("Databases:\n" + dbs);

      for (const datname of dbs.split("\n").map((s) => s.trim()).filter(Boolean)) {
        const tables = await exec(
          conn,
          `docker exec -i ${db} psql -U postgres -d ${datname} -t -A -c "select count(*)::text || ':' || coalesce(string_agg(tablename, ',' order by tablename), '') from pg_tables where schemaname='public';"`,
        ).catch((e) => `err:${e.message}`);
        console.log(`DB ${datname}: ${tables.trim()}`);
      }

      const snap = await exec(
        conn,
        `docker exec -i ${db} psql -U postgres -d postgres -t -A -c "select id from public.workshop_app_snapshots limit 1;" 2>/dev/null || echo none`,
      ).catch(() => "none");
      console.log("workshop snapshot on postgres:", snap.trim());
    } catch (e) {
      console.error(e.message);
    }
    conn.end();
  })
  .connect({ host: "2.25.237.179", username: "root", password, port: 22 });
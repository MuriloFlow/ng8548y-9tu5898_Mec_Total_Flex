import { Client } from "ssh2";

const password = process.env.SSH_PASSWORD;
if (!password) process.exit(1);

const sql = `
select o.number,
       o.created_at::text as order_created,
       o.updated_at::text as order_updated,
       o.finished_at::text as finished,
       (select min(i.created_at)::text from order_items i where i.order_id = o.id) as first_item,
       (select min(a.occurred_at)::text from audit_events a where a.entity_type='order' and a.entity_id=o.id and a.action='created') as audit_order_created
from service_orders o
where o.deleted_at is null
order by o.number desc
limit 15;
`;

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
    try {
      const out = await exec(
        conn,
        "docker exec -i supabase-db psql -U postgres -d mecanica_total_flex -v ON_ERROR_STOP=1",
        sql,
      );
      console.log(out);
    } catch (e) {
      console.error(e.message);
    }
    conn.end();
  })
  .connect({ host: "2.25.237.179", username: "root", password, port: 22 });
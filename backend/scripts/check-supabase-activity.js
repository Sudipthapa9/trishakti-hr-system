const { Client } = require("pg");

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("SUPABASE_ACTIVITY_DATABASE_URL is not configured.");
  }

  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 10000,
    query_timeout: 15000,
  });
  try {
    await client.connect();
    await client.query("SELECT count(*) FROM public.jobs");
    console.log("Supabase database activity check succeeded.");
  } finally {
    await client.end().catch(() => {});
  }
}

main().catch(() => {
  console.error("Supabase database activity check failed. Check the database secret and project status.");
  process.exitCode = 1;
});

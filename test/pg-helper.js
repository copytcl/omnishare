// 可选：设置 TEST_DATABASE_URL 后，测试改跑 PostgreSQL 后端。
// 注意：会清空该连接指向数据库的 public schema —— 请务必使用测试专用库！
export async function useTestDatabase() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return;
  process.env.DATABASE_URL = url;
  const { default: pg } = await import("pg");
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  await client.query("DROP SCHEMA IF EXISTS public CASCADE");
  await client.query("CREATE SCHEMA public");
  await client.end();
  console.log("[test] 数据库后端: PostgreSQL", url.replace(/:\/\/[^@]*@/, "://***@"));
}
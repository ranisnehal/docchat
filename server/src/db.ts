import pg from "pg";
import bcrypt from "bcryptjs";
export const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });

export const migrate = async () => {
  await db.query(`
    CREATE EXTENSION IF NOT EXISTS vector;
    CREATE TABLE IF NOT EXISTS users(id serial PRIMARY KEY, email text UNIQUE NOT NULL, hash text NOT NULL);
    CREATE TABLE IF NOT EXISTS documents(id serial PRIMARY KEY,
      user_id int NOT NULL REFERENCES users ON DELETE CASCADE, name text NOT NULL,
      uploaded_at timestamptz DEFAULT now(), UNIQUE(user_id,name));
    CREATE TABLE IF NOT EXISTS chunks(id serial PRIMARY KEY,
      document_id int NOT NULL REFERENCES documents ON DELETE CASCADE,
      page int NOT NULL, content text NOT NULL, embedding vector NOT NULL);
  `);
  const email = "demo@lexora.app";
  const password = "LexoraDemo123!";
  const result = await db.query("SELECT * FROM users WHERE email = $1", [email]);
  if (result.rowCount === 0) {
    const hash = await bcrypt.hash(password, 10);
    await db.query("INSERT INTO users (email, hash) VALUES ($1, $2)", [email, hash]);
  }
};

import pg from "pg";
export const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
export const migrate = () => db.query(`
  CREATE EXTENSION IF NOT EXISTS vector;
  CREATE TABLE IF NOT EXISTS users(id serial PRIMARY KEY, email text UNIQUE NOT NULL, hash text NOT NULL);
  CREATE TABLE IF NOT EXISTS documents(id serial PRIMARY KEY,
    user_id int NOT NULL REFERENCES users ON DELETE CASCADE, name text NOT NULL,
    uploaded_at timestamptz DEFAULT now(), UNIQUE(user_id,name));
  CREATE TABLE IF NOT EXISTS chunks(id serial PRIMARY KEY,
    document_id int NOT NULL REFERENCES documents ON DELETE CASCADE,
    page int NOT NULL, content text NOT NULL, embedding vector NOT NULL);
`);

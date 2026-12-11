import express, { type Request, type Response, type NextFunction } from "express";
import cookies from "cookie-parser";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import multer from "multer";
import rateLimit from "express-rate-limit";
import { db, migrate } from "./db.js";
import { ingest } from "./ingest.js";
import { ask } from "./ask.js";

const SECRET = process.env.JWT_SECRET!;
if (!SECRET) throw new Error("JWT_SECRET is required");
const app = express();
app.use(express.json(), cookies());
const limit = rateLimit({ windowMs: 60_000, limit: 20,
  keyGenerator: (req, res) => String(res.locals.uid ?? req.body?.email ?? "anon") });

const login = (res: Response, id: number) =>
  res.cookie("token", jwt.sign({ id }, SECRET, { expiresIn: "1d" }),
    { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production" }).json({ ok: true });

app.post("/auth/signup", limit, async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || typeof password !== "string" || password.length < 8)
    return void res.status(400).json({ error: "Email and a password of 8+ characters required" });
  const r = await db.query("INSERT INTO users(email,hash) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING id",
    [email.toLowerCase(), await bcrypt.hash(password, 12)]);
  if (!r.rows[0]) return void res.status(409).json({ error: "Could not sign up with that email" });
  login(res, r.rows[0].id);
});
app.post("/auth/login", limit, async (req, res) => {
  const { email, password } = req.body ?? {};
  const { rows } = await db.query("SELECT * FROM users WHERE email=$1", [String(email).toLowerCase()]);
  if (!rows[0] || !(await bcrypt.compare(String(password), rows[0].hash)))
    return void res.status(401).json({ error: "Wrong email or password" });
  login(res, rows[0].id);
});
app.post("/auth/logout", (_req, res) => void res.clearCookie("token").json({ ok: true }));

app.use((req: Request, res: Response, next: NextFunction) => {
  try { res.locals.uid = (jwt.verify(req.cookies.token, SECRET) as { id: number }).id; next(); }
  catch { res.status(401).json({ error: "Please log in" }); }
});

const upload = multer({ limits: { fileSize: 15e6 } });
app.get("/documents", async (_req, res) => {
  const r = await db.query("SELECT id,name,uploaded_at FROM documents WHERE user_id=$1 ORDER BY uploaded_at DESC", [res.locals.uid]);
  res.json(r.rows);
});
app.post("/documents", limit, upload.single("file"), async (req, res) => {
  if (!req.file) return void res.status(400).json({ error: "Attach a PDF" });
  await ingest(res.locals.uid, req.file.originalname, req.file.buffer);
  res.json({ ok: true });
});
app.delete("/documents/:id", async (req, res) => {
  const r = await db.query("DELETE FROM documents WHERE id=$1 AND user_id=$2", [Number(req.params.id) || 0, res.locals.uid]);
  res.status(r.rowCount ? 200 : 404).json({ ok: !!r.rowCount });
});
app.post("/ask", limit, async (req, res) => {
  const q = String(req.body?.question ?? "").trim().slice(0, 1000);
  if (!q) return void res.status(400).json({ error: "Ask a question" });
  res.json(await ask(res.locals.uid, q));
});
app.use((e: Error, _q: Request, res: Response, _n: NextFunction) => {
  console.error(e.message);
  res.status(400).json({ error: "Request failed. Check the file and try again." });
});

await migrate();
app.listen(4000);

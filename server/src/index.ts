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
const authLimit = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => req.ip ?? "unknown",
});
const limit = rateLimit({ windowMs: 60_000, limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req, res) => String(res.locals.uid ?? req.ip ?? "anon") });

const login = (res: Response, id: number) =>
  res.cookie("token", jwt.sign({ id }, SECRET, { expiresIn: "1d" }),
    { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production" }).json({ ok: true });

app.post("/auth/signup", authLimit, async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== "string" || password.length < 8)
    return void res.status(400).json({ error: "A valid email and a password of 8+ characters are required" });
  const r = await db.query("INSERT INTO users(email,hash) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING id",
    [email.trim().toLowerCase(), await bcrypt.hash(password, 12)]);
  if (!r.rows[0]) return void res.status(409).json({ error: "Could not sign up with that email" });
  login(res, r.rows[0].id);
});
app.post("/auth/login", authLimit, async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || typeof password !== "string")
    return void res.status(400).json({ error: "Email and password required" });
  const { rows } = await db.query("SELECT * FROM users WHERE email=$1", [email.trim().toLowerCase()]);
  if (!rows[0] || !(await bcrypt.compare(String(password), rows[0].hash)))
    return void res.status(401).json({ error: "Wrong email or password" });
  login(res, rows[0].id);
});
app.post("/auth/logout", (_req, res) => void res.clearCookie("token", { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production" }).json({ ok: true }));
app.get("/health", (_req, res) => res.json({ ok: true }));

app.use((req: Request, res: Response, next: NextFunction) => {
  try { res.locals.uid = (jwt.verify(req.cookies.token, SECRET) as { id: number }).id; next(); }
  catch { res.status(401).json({ error: "Please log in" }); }
});

const upload = multer({
  limits: { fileSize: 15e6, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== "application/pdf") return cb(new Error("Attach a PDF"));
    cb(null, true);
  },
});
app.get("/documents", async (_req, res) => {
  const r = await db.query("SELECT id,name,uploaded_at FROM documents WHERE user_id=$1 ORDER BY uploaded_at DESC", [res.locals.uid]);
  res.json(r.rows);
});
app.post("/documents", limit, upload.single("file"), async (req, res) => {
  if (!req.file) return void res.status(400).json({ error: "Attach a PDF" });
  const name = req.file.originalname.normalize("NFC").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0,255);
  if (!name) return void res.status(400).json({ error: "A valid PDF filename is required" });
  const result = await ingest(res.locals.uid, name, req.file.buffer);
  res.json({ ok: true, warning: result.warning, links: result.links });
});
app.delete("/documents/:id", async (req, res) => {
  const r = await db.query("DELETE FROM documents WHERE id=$1 AND user_id=$2", [Number(req.params.id) || 0, res.locals.uid]);
  res.status(r.rowCount ? 200 : 404).json({ ok: !!r.rowCount });
});
app.post("/ask", limit, async (req, res) => {
  const q = String(req.body?.question ?? "").trim().slice(0, 1000);
  if (!q) return void res.status(400).json({ error: "Ask a question" });
  const rawIds = req.body?.documentIds;
  const documentIds = rawIds == null ? null : (Array.isArray(rawIds)
    ? [...new Set(rawIds.map((id: unknown) => Number(id)).filter((id: number) => Number.isInteger(id) && id > 0))]
    : []);
  res.json(await ask(res.locals.uid, q, documentIds));
});
app.use((e: Error & { status?: number }, q: Request, res: Response, _n: NextFunction) => {
  console.error(JSON.stringify({ method: q.method, path: q.path, name: e.name, message: e.message }));
  if (e.name === "MulterError" || e.message === "Attach a PDF")
    return void res.status(400).json({ error: "Attach a valid PDF smaller than 15 MB" });
  if (/PDF|text found|read this PDF/i.test(e.message))
    return void res.status(400).json({ error: "Request failed. Check the PDF and try again." });
  res.status(500).json({ error: "Server error. Please try again." });
});

await migrate();
app.listen(4000);

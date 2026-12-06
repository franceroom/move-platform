// Applique db/schema.sql (idempotent) puis crée l'admin si ADMIN_EMAIL/ADMIN_PASSWORD sont posés
// et qu'aucun utilisateur n'existe. Lancé automatiquement au démarrage (npm start).
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { Client } = require("pg");
const bcrypt = require("bcryptjs");

(async () => {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL manquante (.env)");
    process.exit(1);
  }
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL.includes("render.com") ? { rejectUnauthorized: false } : false
  });
  await client.connect();
  const sql = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");
  await client.query(sql);
  console.log("[migrate] schéma OK");

  // Code postal vide → repris de l'adresse interne si elle en contient un (5 chiffres). Rien n'est deviné.
  const { rows: sansCp } = await client.query("SELECT id, adresse FROM listings WHERE code_postal = '' AND adresse <> ''");
  for (const r of sansCp) {
    const m = String(r.adresse).match(/\b(\d{5})\b/);
    if (m) await client.query("UPDATE listings SET code_postal = $1 WHERE id = $2", [m[1], r.id]);
  }
  // Nom de rue public vide → tiré de l'adresse interne, sans numéro ni bâtiment.
  const { streetName } = require("../server/lib/address");
  const { rows: sansRue } = await client.query("SELECT id, adresse FROM listings WHERE rue = '' AND adresse <> ''");
  for (const r of sansRue) {
    const rue = streetName(r.adresse);
    if (rue) await client.query("UPDATE listings SET rue = $1 WHERE id = $2", [rue, r.id]);
  }

  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const { rows } = await client.query("SELECT COUNT(*)::int AS n FROM users");
    if (rows[0].n === 0) {
      const hash = bcrypt.hashSync(process.env.ADMIN_PASSWORD, 10);
      await client.query(
        "INSERT INTO users (email, password_hash, first_name, last_name, role) VALUES ($1,$2,'Admin','France Room','admin')",
        [process.env.ADMIN_EMAIL.toLowerCase(), hash]);
      console.log("[migrate] admin créé :", process.env.ADMIN_EMAIL);
    } else {
      console.log("[migrate] utilisateurs existants — pas de création admin");
    }
  }
  await client.end();
})().catch(e => { console.error(e); process.exit(1); });

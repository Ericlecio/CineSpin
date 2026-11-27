// Popula o banco de TESTES (emulador local). Nunca toca no Firebase real.
//
//   npm run seed                      -> dados de exemplo
//   npm run seed -- backup.json       -> cópia do backup (botão "Baixar backup" do app)
//
// Os emuladores precisam estar rodando (npm run dev).

import { readFileSync, existsSync } from "node:fs";

const PROJECT = "demo-cinespin";
const FS = "127.0.0.1:8080";
const AUTH = "127.0.0.1:9099";
const PASSWORD = "cinespin-dev";

process.env.FIRESTORE_EMULATOR_HOST = FS;
process.env.FIREBASE_AUTH_EMULATOR_HOST = AUTH;
process.env.GCLOUD_PROJECT = PROJECT;

const { initializeApp } = await import("firebase-admin/app");
const { getFirestore } = await import("firebase-admin/firestore");
const { getAuth } = await import("firebase-admin/auth");

// ---------------------------------------------------------------- helpers
const env = existsSync(".env")
  ? Object.fromEntries(
      readFileSync(".env", "utf8")
        .split(/\r?\n/)
        .filter((l) => /^[A-Z_]+=/.test(l))
        .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
    )
  : {};

const emails = (env.VITE_ALLOWED_EMAILS || "eu@teste.com,par@teste.com")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

try {
  await fetch(`http://${FS}/`);
} catch {
  console.error("❌ Emuladores não estão rodando. Abra outro terminal com: npm run dev");
  process.exit(1);
}

// Limpa tudo antes (resultado sempre previsível)
await fetch(`http://${FS}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: "DELETE" });
await fetch(`http://${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: "DELETE" });

initializeApp({ projectId: PROJECT });
const db = getFirestore();
const auth = getAuth();

const backupPath = process.argv[2];
const backup = backupPath ? JSON.parse(readFileSync(backupPath, "utf8")) : null;
if (backup && backup.app !== "CineSpin") {
  console.error("❌ Esse arquivo não é um backup do CineSpin.");
  process.exit(1);
}
const data = backup?.data ?? {};

// ------------------------------------------------------------- usuários
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const users = emails.map((email, i) => {
  const fromBackup = Object.entries(data.users ?? {}).find(
    ([, u]) => String(u.email).toLowerCase() === email,
  );
  return {
    uid: fromBackup?.[0] ?? `dev-user-${i + 1}`,
    email,
    name: fromBackup?.[1]?.name ?? capital(email.split("@")[0].replace(/[^a-z]/gi, "").slice(0, 10) || `Teste${i + 1}`),
    pronoun: fromBackup?.[1]?.pronoun ?? null,
  };
});

for (const u of users) {
  await auth.createUser({
    uid: u.uid,
    email: u.email,
    emailVerified: true,
    password: PASSWORD,
    displayName: u.name,
  });
}

// ------------------------------------------------------------- documentos
const batchWrite = async (entries) => {
  for (let i = 0; i < entries.length; i += 400) {
    const batch = db.batch();
    entries.slice(i, i + 400).forEach(([path, value]) => batch.set(db.doc(path), value));
    await batch.commit();
  }
};

const docs = [["config/access", { emails }]];

if (backup) {
  for (const name of ["movies", "users", "golden_tickets", "matches"])
    for (const [id, value] of Object.entries(data[name] ?? {})) docs.push([`${name}/${id}`, value]);
  for (const key of ["config/settings", "state/roulette", "state/invite"])
    if (data[key]) docs.push([key, data[key]]);
  // Nos testes, começa sem filme sorteado/bloqueado (para não "travar")
  docs.push(["state/roulette", { ...(data["state/roulette"] ?? {}), selectedMovieId: null, lockedMovieId: null }]);
} else {
  const [a, b = a] = users;
  const now = Date.now();
  const iso = (daysAgo) => new Date(now - daysAgo * 86400000).toISOString();
  const sample = [
    [157336, "Interestelar", "/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg", "/xJHokMbljvjADYdit5fK5VQsXEG.jpg", "2014-11-06", 169, ["Ficção científica", "Drama", "Aventura"], a],
    [693134, "Duna: Parte Dois", "/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg", "/xOMo8BRK7PfcJv9JCnx7s5hj0PX.jpg", "2024-02-29", 167, ["Ficção científica", "Aventura"], b],
    [872585, "Oppenheimer", "/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg", "/fm6KqXpk3M2HVveHwCrBSSBaO0V.jpg", "2023-07-20", 180, ["Drama", "História"], a],
    [346698, "Barbie", "/iuFNMS8U5cb6xfzi51Dbkovj7vU.jpg", "/nHf61UzkfFno5X1ofIhugCPus2R.jpg", "2023-07-20", 114, ["Comédia", "Aventura"], b],
    [1022789, "Divertida Mente 2", "/vpnVM9B6NMmQpWeZvzLvDESb2QY.jpg", "/stKGOm8UyhuLPR9sZLjs5AkmncA.jpg", "2024-06-20", 97, ["Animação", "Família"], b],
    [792307, "Pobres Criaturas", "/kCGlIMHnOm8JPXq3rXM6c5wMxcT.jpg", "/bQS43HSLZzMjZkcHJz4fGc7fNdz.jpg", "2024-02-01", 141, ["Ficção científica", "Romance"], a],
    [419430, "Corra!", "/tFXcEccSQMf3lfhfXKSU9iRBpa3.jpg", null, "2017-05-18", 104, ["Terror", "Mistério"], b],
  ];
  // Filme de saga na lista (para testar a sugestão de sequência ao marcar como assistido)
  sample.splice(5, 0, [1858, "Transformers", "/8YyaPO2MwMhHtuuFDhj80wt7CFv.jpg", "/iCDMBi6WLjUBnt24dNwHqqF81UL.jpg", "2007-06-27", 144, ["Aventura", "Ficção científica", "Ação"], a]);
  sample.forEach(([tmdbId, title, poster, backdrop, release, runtime, genres, owner], i) => {
    const watched = i >= 6;
    docs.push([
      `movies/sample-${i}`,
      {
        tmdbId, mediaType: "movie", title, poster_path: poster, backdrop_path: backdrop,
        release_date: release, runtime, genres, overview: "", vote_average: 8,
        addedBy: owner.name, addedByUid: owner.uid, addedAt: iso(30 - i * 3),
        status: watched ? "watched" : "pool",
        ...(watched
          ? { watchedAt: iso(i * 4), ratings: i === 6 ? { [a.uid]: 5, [b.uid]: 4 } : { [b.uid]: 3 } }
          : {}),
      },
    ]);
  });
  docs.push(["config/settings", { anniversary: "09-12", streamings: [] }]);
  docs.push(["state/roulette", { selectedMovieId: null, lockedMovieId: null }]);
  const month = new Date().toISOString().slice(0, 7);
  users.forEach((u) => docs.push([`golden_tickets/${u.uid}`, { ticketBalance: 2, lastClaimedMonth: month }]));
}

users.forEach((u) =>
  docs.push([`users/${u.uid}`, { ...(data.users?.[u.uid] ?? {}), uid: u.uid, name: u.name, email: u.email, photoURL: null, pronoun: u.pronoun }]),
);

await batchWrite(docs);

const movies = docs.filter(([p]) => p.startsWith("movies/")).length;
console.log(`\n✅ Banco de testes pronto (${backup ? "cópia do backup" : "dados de exemplo"}): ${movies} títulos.`);
console.log("\n👤 Contas de teste (botões na tela de login do npm run dev):");
users.forEach((u) => console.log(`   • ${u.name} — ${u.email}`));
console.log(`\n🔧 Painel do banco de testes: http://127.0.0.1:4000/firestore\n`);
process.exit(0);

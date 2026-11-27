// Backup em JSON de tudo que está no Firestore, e restauração segura
// (só recria filmes que não existem mais; nunca sobrescreve nada).

import { collection, doc, getDoc, getDocs, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import type { SavedMovie } from "../types";

const COLLECTIONS = ["movies", "users", "golden_tickets", "matches"] as const;
const SINGLE_DOCS = [
  ["config", "settings"],
  ["state", "roulette"],
  ["state", "invite"],
] as const;

export async function createBackup() {
  const data: Record<string, Record<string, unknown>> = {};
  for (const name of COLLECTIONS) {
    const snap = await getDocs(collection(db, name));
    data[name] = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
  }
  for (const [col, id] of SINGLE_DOCS) {
    const snap = await getDoc(doc(db, col, id));
    if (snap.exists()) data[`${col}/${id}`] = snap.data();
  }
  return {
    app: "CineSpin",
    version: 1,
    createdAt: new Date().toISOString(),
    data,
  };
}

/** Salva o arquivo: no celular abre o "Compartilhar" (Drive, WhatsApp...), no PC baixa. */
export async function saveFile(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function downloadBackup() {
  const backup = await createBackup();
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const date = backup.createdAt.slice(0, 10);
  await saveFile(blob, `cinespin-backup-${date}.json`);
  return Object.keys(backup.data.movies ?? {}).length;
}

/** Recria filmes do backup que foram apagados (os seus e o histórico). Retorna quantos foram restaurados. */
export async function restoreMissingMovies(file: File) {
  const parsed = JSON.parse(await file.text());
  if (parsed?.app !== "CineSpin" || !parsed.data?.movies) throw new Error("Arquivo inválido");
  const current = await getDocs(collection(db, "movies"));
  const existing = new Set(current.docs.map((d) => d.id));
  let restored = 0;
  for (const [id, movie] of Object.entries(parsed.data.movies as Record<string, Omit<SavedMovie, "id">>)) {
    if (existing.has(id)) continue;
    try {
      await setDoc(doc(db, "movies", id), movie);
      restored++;
    } catch {
      // filme da lista do par: só ele pode restaurar (cada um mexe na própria lista)
    }
  }
  return restored;
}

import { BarChart2, Film, Heart, ListVideo, Ticket } from "lucide-react";
import type { TabId } from "../types";

export const TABS: { id: TabId; label: string; icon: typeof Ticket }[] = [
  { id: "roleta", label: "Sorteio", icon: Ticket },
  { id: "lista", label: "Lista", icon: ListVideo },
  { id: "match", label: "Match", icon: Heart },
  { id: "historico", label: "Histórico", icon: Film },
  { id: "status", label: "Status", icon: BarChart2 },
];

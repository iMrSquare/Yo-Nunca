export type Screen = 'home' | 'setup' | 'game' | 'admin';

export interface QuestionList {
  id: string;
  name: string;
  color: string;
  questions: string[];
  /** Solo en administración: indica si hay contraseña (el servidor nunca la devuelve). */
  hasPassword?: boolean;
  /** Contraseña nueva pendiente de guardar. */
  password?: string;
  /** Lista protegida: `questions` llega vacía hasta desbloquearla. */
  locked?: boolean;
  questionCount?: number;
}

export interface RecentEntry {
  id: number;
  label: string;
  n: number;
  challenges: number;
  challengesEnabled: boolean;
  when: string;
}

export interface Stats {
  games: number;
  questions: number;
  challenges: number;
  byCat: Record<string, number>;
  recent: RecentEntry[];
}

export interface Card {
  text: string;
  cat: string;
  color: string;
  catId: string;
}

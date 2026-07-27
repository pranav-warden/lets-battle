import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Crest text: "MAN" from "Manchester", "JD" from "John Doe", "T16" from
 * "Team 16". Numbers are kept whole — squads are very often named
 * "Team 1 … Team 16", and first-letter-only initials would collapse all of
 * them onto the same two characters.
 */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) {
    return words[0].slice(0, 3).toUpperCase();
  }

  let out = "";
  for (const word of words) {
    out += /^\d+$/.test(word) ? word : word[0];
    if (out.length >= 3) break;
  }
  return out.slice(0, 3).toUpperCase();
}

/** Stable hue per participant so their colour never shifts between views. */
export function hueFor(seedText: string): number {
  let hash = 0;
  for (let i = 0; i < seedText.length; i++) {
    hash = (hash * 31 + seedText.charCodeAt(i)) >>> 0;
  }
  return hash % 360;
}

import { en, type Messages } from "./dictionaries/en";
import { zh } from "./dictionaries/zh";
import { defaultLocale, type Locale } from "./config";

const dictionaries: Record<Locale, Messages> = { en, zh };

export function getDictionary(locale: Locale): Messages {
  return dictionaries[locale] ?? dictionaries[defaultLocale];
}

export type Vars = Record<string, string | number>;
export type TFunction = (key: string, vars?: Vars) => string;

/** Walk a dotted key path (e.g. "nav.signedInAs") to a leaf string. */
function lookup(dict: unknown, key: string): string | undefined {
  let cur: unknown = dict;
  for (const part of key.split(".")) {
    if (cur && typeof cur === "object" && part in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof cur === "string" ? cur : undefined;
}

function interpolate(str: string, vars?: Vars): string {
  if (!vars) return str;
  return str.replace(/\{(\w+)\}/g, (_, k) =>
    k in vars ? String(vars[k]) : `{${k}}`,
  );
}

/**
 * Build a translator bound to a locale. Falls back to English, then to the raw
 * key, so a missing translation degrades gracefully instead of crashing.
 */
export function makeT(locale: Locale): TFunction {
  const dict = getDictionary(locale);
  return (key, vars) => interpolate(lookup(dict, key) ?? lookup(en, key) ?? key, vars);
}

export { en, zh };
export type { Messages };

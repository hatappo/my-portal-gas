declare var PortalI18n: {
  preference(language: unknown): 'auto' | 'ja' | 'en';
  resolve(preference: unknown, languages?: readonly string[]): 'ja' | 'en';
  normalize(language: unknown): 'ja' | 'en';
  t(key: string, language?: string, values?: Record<string, string | number>): string;
  translate(text: string, language: string): string;
};
declare var PortalThemes: {
  light: readonly string[];
  dark: readonly string[];
  auto: { light: string; dark: string };
  all: readonly string[];
  isTheme(theme: unknown): boolean;
  label(theme: string): string;
};
declare var PortalCacheDurations: {
  actions: { defaultSeconds: number; choices: readonly number[] };
  normalize(kind: 'actions', value: unknown): number;
  isChoice(kind: 'actions', value: unknown): boolean;
  label(kind: 'actions', seconds: number): string;
};

declare var PortalSlackSettings: { readonly limit: number };

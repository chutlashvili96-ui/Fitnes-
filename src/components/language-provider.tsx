"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { Language, translate } from "@/lib/i18n";

export type Theme = "light" | "dark" | "system";
type LanguageContextValue = { language: Language; setLanguage: (language: Language) => void; theme: Theme; setTheme: (theme: Theme) => void; t: (key: string) => string };
const LanguageContext = createContext<LanguageContextValue | null>(null);
const supported: Language[] = ["en", "ka", "de"];

function applyTheme(theme: Theme) {
  const active = theme === "system" ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : theme;
  document.documentElement.dataset.theme = active;
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>("en");
  const [theme, setThemeState] = useState<Theme>("system");

  useEffect(() => {
    const saved = localStorage.getItem("form-ai-language");
    if (saved && supported.includes(saved as Language)) setLanguageState(saved as Language);
    document.documentElement.lang = saved && supported.includes(saved as Language) ? saved : "en";
    const savedTheme = localStorage.getItem("form-ai-theme");
    if (savedTheme === "light" || savedTheme === "dark" || savedTheme === "system") { setThemeState(savedTheme); applyTheme(savedTheme); }

    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      void (async () => {
        try {
          const supabase = createSupabaseBrowserClient();
          const { data: { user } } = await supabase.auth.getUser();
          if (!user) return;
          const { data } = await supabase.from("user_preferences").select("language,theme").eq("user_id", user.id).maybeSingle();
          if (data?.language && supported.includes(data.language as Language)) {
            setLanguageState(data.language as Language);
            localStorage.setItem("form-ai-language", data.language);
            document.documentElement.lang = data.language;
          }
          if (data?.theme === "light" || data?.theme === "dark" || data?.theme === "system") {
            setThemeState(data.theme); localStorage.setItem("form-ai-theme", data.theme); applyTheme(data.theme);
          }
        } catch { /* Language stays available locally if preferences cannot load. */ }
      })();
    }
  }, []);

  useEffect(() => {
    applyTheme(theme);
    if (theme !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => applyTheme("system");
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [theme]);

  function setLanguage(next: Language) {
    setLanguageState(next);
    localStorage.setItem("form-ai-language", next);
    document.documentElement.lang = next;
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      void (async () => {
        try {
          const supabase = createSupabaseBrowserClient();
          const { data: { user } } = await supabase.auth.getUser();
          if (user) await supabase.from("user_preferences").update({ language: next }).eq("user_id", user.id);
        } catch { /* The local language choice remains usable while offline. */ }
      })();
    }
  }

  function setTheme(next: Theme) {
    setThemeState(next); localStorage.setItem("form-ai-theme", next); applyTheme(next);
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      void (async () => {
        try { const supabase = createSupabaseBrowserClient(); const { data: { user } } = await supabase.auth.getUser(); if (user) await supabase.from("user_preferences").upsert({ user_id: user.id, theme: next }, { onConflict: "user_id" }); } catch { /* The local choice remains available offline. */ }
      })();
    }
  }

  const value = useMemo(() => ({ language, setLanguage, theme, setTheme, t: (key: string) => translate(language, key) }), [language, theme]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used inside LanguageProvider");
  return context;
}

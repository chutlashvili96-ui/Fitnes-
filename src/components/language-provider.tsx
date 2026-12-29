"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { Language, translate } from "@/lib/i18n";

type LanguageContextValue = { language: Language; setLanguage: (language: Language) => void; t: (key: string) => string };
const LanguageContext = createContext<LanguageContextValue | null>(null);
const supported: Language[] = ["en", "ka", "de"];

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>("en");

  useEffect(() => {
    const saved = localStorage.getItem("form-ai-language");
    if (saved && supported.includes(saved as Language)) setLanguageState(saved as Language);
    document.documentElement.lang = saved && supported.includes(saved as Language) ? saved : "en";

    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      void (async () => {
        try {
          const supabase = createSupabaseBrowserClient();
          const { data: { user } } = await supabase.auth.getUser();
          if (!user) return;
          const { data } = await supabase.from("user_preferences").select("language").eq("user_id", user.id).maybeSingle();
          if (data?.language && supported.includes(data.language as Language)) {
            setLanguageState(data.language as Language);
            localStorage.setItem("form-ai-language", data.language);
            document.documentElement.lang = data.language;
          }
        } catch { /* Language stays available locally if preferences cannot load. */ }
      })();
    }
  }, []);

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

  const value = useMemo(() => ({ language, setLanguage, t: (key: string) => translate(language, key) }), [language]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used inside LanguageProvider");
  return context;
}

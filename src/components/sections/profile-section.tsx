"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, LoaderCircle, Settings2, UserRound } from "lucide-react";

type ProfileData = {
  display_name: string;
  age: number | null;
  sex: string | null;
  height_cm: number | null;
  current_weight_kg: number | null;
  target_weight_kg: number | null;
  goal: string | null;
  experience: string | null;
  activity_level: string | null;
  training_days: number | null;
  training_location: string | null;
  equipment: string[] | null;
  injuries: string[] | null;
  limitations: string[] | null;
};
type Preferences = { dietary_preferences: string[] | null; allergies: string[] | null; food_restrictions: string[] | null; disliked_foods: string[] | null; meals_per_day: number | null };

export function ProfileSection({ t, onSettings }: { t: (key: string) => string; onSettings: () => void }) {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void fetch("/api/profile").then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(response.status === 404 ? t("profile.missing") : t("profile.loadError"));
      return data as { profile: ProfileData; preferences: Preferences | null };
    }).then((data) => {
      if (!active) return;
      setProfile(data.profile);
      setPreferences(data.preferences);
    }).catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : t("profile.loadError"));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [t]);

  const goalKeys: Record<string, string> = { fat_loss: "onboard.fatLoss", muscle_gain: "onboard.muscleGain", recomposition: "onboard.recomp", weight_maintenance: "onboard.maintenance", general_fitness: "onboard.generalFitness", strength: "onboard.strength" };
  const goalKey = profile?.goal ? goalKeys[profile.goal] ?? "" : "";
  const experienceKey = profile?.experience ? `onboard.${profile.experience}` : "";
  const activityKey = profile?.activity_level === "very_active" ? "onboard.veryActive" : profile?.activity_level ? `onboard.${profile.activity_level}` : "";
  const locationKey = profile?.training_location ? `onboard.${profile.training_location}` : "";
  const sexKey = profile?.sex === "prefer_not_to_say" ? "onboard.sexPrivate" : profile?.sex ? `onboard.${profile.sex}` : "";

  return <div className="profile-page">
    <section className="profile-hero-card">
      <div className="profile-hero-avatar">{profile?.display_name?.slice(0, 1).toLocaleUpperCase() ?? <UserRound size={24}/>}</div>
      <div className="profile-hero-copy"><span className="feature-label"><UserRound size={14}/>{t("profile.personalDetails")}</span><h2>{loading ? t("common.loading") : profile?.display_name ?? t("profile.missing")}</h2><p>{t("profile.privateNote")}</p></div>
      <Link href="/onboarding" className="secondary-button profile-edit-link">{t("settings.editProfile")}<ArrowRight size={15}/></Link>
    </section>
    {loading ? <div className="record-empty"><LoaderCircle className="spin" size={19}/>{t("common.loading")}</div> : error ? <section className="record-empty profile-error" role="alert"><strong>{error}</strong><Link href="/onboarding" className="secondary-button">{t("profile.completeProfile")}</Link></section> : profile && <>
      <section className="profile-stat-grid" aria-label={t("profile.personalDetails")}>
        <ProfileStat label={t("onboard.currentWeight")} value={profile.current_weight_kg == null ? "—" : `${profile.current_weight_kg} kg`}/>
        <ProfileStat label={t("onboard.targetWeight")} value={profile.target_weight_kg == null ? "—" : `${profile.target_weight_kg} kg`}/>
        <ProfileStat label={t("onboard.height")} value={profile.height_cm == null ? "—" : `${profile.height_cm} cm`}/>
        <ProfileStat label={t("onboard.age")} value={profile.age == null ? "—" : `${profile.age}`}/>
        <ProfileStat label={t("onboard.sex")} value={sexKey ? t(sexKey) : "—"}/>
      </section>
      <div className="profile-details-grid">
        <section className="profile-detail-card"><header><div className="settings-card-icon"><UserRound size={17}/></div><div><h3>{t("profile.trainingPreferences")}</h3><p>{t("profile.trainingPreferencesBody")}</p></div></header><dl>
          <ProfileRow label={t("onboard.goal")} value={goalKey ? t(goalKey) : "—"}/>
          <ProfileRow label={t("onboard.experience")} value={experienceKey ? t(experienceKey) : "—"}/>
          <ProfileRow label={t("onboard.activityLevel")} value={activityKey ? t(activityKey) : "—"}/>
          <ProfileRow label={t("onboard.location")} value={locationKey ? t(locationKey) : "—"}/>
          <ProfileRow label={t("onboard.days")} value={profile.training_days == null ? "—" : `${profile.training_days} ${t("onboard.day")}`}/>
          <ProfileRow label={t("onboard.equipment")} value={profile.equipment?.join(", ") || t("profile.notSet")}/>
          <ProfileRow label={t("onboard.injuries")} value={profile.injuries?.join(", ") || t("profile.notSet")}/>
          <ProfileRow label={t("onboard.restrictions")} value={profile.limitations?.join(", ") || t("profile.notSet")}/>
        </dl></section>
        <section className="profile-detail-card"><header><div className="settings-card-icon"><Settings2 size={17}/></div><div><h3>{t("profile.nutritionPreferences")}</h3><p>{t("profile.nutritionPreferencesBody")}</p></div></header><dl>
          <ProfileRow label={t("onboard.diet")} value={preferences?.dietary_preferences?.join(", ") || t("profile.notSet")}/>
          <ProfileRow label={t("onboard.allergies")} value={preferences?.allergies?.join(", ") || t("profile.notSet")}/>
          <ProfileRow label={t("onboard.restrictions")} value={preferences?.food_restrictions?.join(", ") || t("profile.notSet")}/>
          <ProfileRow label={t("onboard.avoid")} value={preferences?.disliked_foods?.join(", ") || t("profile.notSet")}/>
          <ProfileRow label={t("onboard.meals")} value={preferences?.meals_per_day == null ? "—" : `${preferences.meals_per_day} ${t("onboard.meal")}`}/>
        </dl></section>
      </div>
      <button type="button" onClick={onSettings} className="profile-settings-link">{t("nav.settings")} <ArrowRight size={15}/></button>
    </>}
  </div>;
}

function ProfileStat({ label, value }: { label: string; value: string }) {
  return <article className="profile-stat-card"><span>{label}</span><strong>{value}</strong></article>;
}

function ProfileRow({ label, value }: { label: string; value: string }) {
  return <div className="profile-row"><dt>{label}</dt><dd>{value}</dd></div>;
}

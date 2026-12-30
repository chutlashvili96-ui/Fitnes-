import { Trophy } from "lucide-react";
import { personalRecords, weekSummary, type LoggedSession } from "@/lib/training";

export function TrainingAnalytics({ sessions, t }: { sessions: LoggedSession[]; t: (key: string) => string }) {
  const week = weekSummary(sessions);
  const records = personalRecords(sessions).slice(0, 6);
  return <section className="training-card">
    <div><h2>{t("training.title")}</h2><p>{t("training.body")}</p></div>
    <div className="training-stats">
      <div><span>{t("training.weekVolume")}</span><strong>{week.volumeKg.toLocaleString()} kg</strong></div>
      <div><span>{t("training.weekSets")}</span><strong>{week.sets}</strong></div>
      <div><span>{t("training.weekSessions")}</span><strong>{week.sessions}</strong></div>
    </div>
    <div><h3><Trophy size={14}/> {t("training.records")}</h3>
      {records.length === 0 ? <p>{t("training.noData")}</p> : records.map((record) => <div className="training-record" key={record.name}>
        <div><strong>{record.name}</strong><span>{t("training.best")}: {record.heaviest} kg</span></div>
        <div><strong>{record.e1rm ? `${record.e1rm} kg` : "—"}</strong><span>{t("training.e1rm")}</span></div>
      </div>)}
    </div>
  </section>;
}

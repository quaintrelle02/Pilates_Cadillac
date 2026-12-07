import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './Layout';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { ParticipantsPage } from '../features/participants/ParticipantsPage';
import { SessionsPage } from '../features/sessions/SessionsPage';
import { VideoAnalysisPage } from '../features/analysis/VideoAnalysisPage';
import { ScoringPage } from '../features/scoring/ScoringPage';
import { CorrectionsPage } from '../features/corrections/CorrectionsPage';
import { StatisticsPage } from '../features/statistics/StatisticsPage';
import { LivePracticePage } from '../features/live/LivePracticePage';
import { ReportsPage } from '../features/reports/ReportsPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { AboutPage } from '../features/about/AboutPage';
import { useAppStore } from '../stores/useAppStore';

export function App() {
  const { init, initialized } = useAppStore();

  useEffect(() => {
    void init();
  }, [init]);

  if (!initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-blush-50 text-sm text-sage-800 dark:bg-slate-950 dark:text-slate-300">
        Memuat aplikasi Pilates Cadillac Monitor...
      </div>
    );
  }

  return (
    <HashRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/participants" element={<ParticipantsPage />} />
          <Route path="/sessions" element={<SessionsPage />} />
          <Route path="/analysis" element={<VideoAnalysisPage />} />
          <Route path="/scoring" element={<ScoringPage />} />
          <Route path="/corrections" element={<CorrectionsPage />} />
          <Route path="/statistics" element={<StatisticsPage />} />
          <Route path="/live" element={<LivePracticePage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </HashRouter>
  );
}

export default App;

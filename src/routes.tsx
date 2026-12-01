import { Route, Routes } from 'react-router-dom';
import AppShell from 'components/app-shell/AppShell';
import CvListPage from 'pages/CvListPage';
import CvPage from 'pages/CvPage';
import LibraryPage from 'pages/LibraryPage';
import PlaceholderPage from 'pages/PlaceholderPage';
import PrintPage from 'pages/PrintPage';
import SettingsPage from 'pages/SettingsPage';

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/cv/:id/print" element={<PrintPage />} />
      <Route element={<AppShell />}>
        <Route index element={<CvListPage />} />
        <Route path="library" element={<LibraryPage />} />
        <Route path="cv/:id" element={<CvPage />} />
        <Route path="offers" element={<PlaceholderPage title="Offres" />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
    </Routes>
  );
}

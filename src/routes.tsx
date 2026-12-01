import { Route, Routes } from 'react-router-dom';
import AppShell from 'components/app-shell/AppShell';
import CvListPage from 'pages/CvListPage';
import ComposePage from 'pages/ComposePage';
import LibraryPage from 'pages/LibraryPage';
import OffersPage from 'pages/OffersPage';
import PrintPage from 'pages/PrintPage';
import SettingsPage from 'pages/SettingsPage';

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/cv/:id/print" element={<PrintPage />} />
      <Route element={<AppShell />}>
        <Route index element={<CvListPage />} />
        <Route path="library" element={<LibraryPage />} />
        <Route path="cv/:id" element={<ComposePage />} />
        <Route path="offers" element={<OffersPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
    </Routes>
  );
}

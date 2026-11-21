import { Route, Routes } from 'react-router-dom';
import { ChatPage } from './pages/ChatPage.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { UploadPage } from './pages/UploadPage.jsx';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/books/:id" element={<ChatPage />} />
      <Route path="/upload" element={<UploadPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

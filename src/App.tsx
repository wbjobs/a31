import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import UploadPage from "@/pages/Upload";
import FramesPage from "@/pages/Frames";
import DoodlePage from "@/pages/Doodle";
import WatermarkPage from "@/pages/Watermark";
import ExportPage from "@/pages/Export";
import Sidebar from "@/components/Sidebar";

export default function App() {
  return (
    <Router>
      <div className="min-h-screen bg-bg font-sans text-text-primary">
        <Sidebar />
        <main className="ml-16">
          <Routes>
            <Route path="/" element={<UploadPage />} />
            <Route path="/frames" element={<FramesPage />} />
            <Route path="/doodle/:frameIndex" element={<DoodlePage />} />
            <Route path="/watermark" element={<WatermarkPage />} />
            <Route path="/export" element={<ExportPage />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}

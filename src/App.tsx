import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import UploadPage from "@/pages/Upload";
import FramesPage from "@/pages/Frames";
import DoodlePage from "@/pages/Doodle";
import ExportPage from "@/pages/Export";

export default function App() {
  return (
    <Router>
      <div className="min-h-screen bg-bg font-sans text-text-primary">
        <Routes>
          <Route path="/" element={<UploadPage />} />
          <Route path="/frames" element={<FramesPage />} />
          <Route path="/doodle/:frameIndex" element={<DoodlePage />} />
          <Route path="/export" element={<ExportPage />} />
        </Routes>
      </div>
    </Router>
  );
}

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Shield, Home } from 'lucide-react';
import { ReliabilityGauge } from './components/ReliabilityGauge';
import { CodeEditor } from './components/CodeEditor';
import { WebcamFeed } from './components/WebcamFeed';
import { TypingCadenceGraph } from './components/TypingCadenceGraph';
import { ActivityLog } from './components/ActivityLog';
import { RecruiterDashboard } from './components/RecruiterDashboard';
import { LandingPage } from './components/LandingPage';
import { useProctoring } from './hooks/useProctoring';

type View = 'landing' | 'proctoring' | 'dashboard';

export default function App() {
  const [currentView, setCurrentView] = useState<View>('landing');

  // Landing Page
  if (currentView === 'landing') {
    return <LandingPage onNavigate={(destination) => setCurrentView(destination)} />;
  }

  // Recruiter Dashboard
  if (currentView === 'dashboard') {
    return (
      <div className="min-h-screen bg-[#0F172A]">
        <RecruiterDashboard />
        <div className="fixed bottom-6 right-6 flex gap-3">
          <button
            onClick={() => setCurrentView('landing')}
            className="flex items-center gap-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg px-4 py-3 font-medium shadow-lg transition-all"
          >
            <Home className="w-5 h-5" />
          </button>
        </div>
      </div>
    );
  }

  // Proctoring View (rendered by a sub‑component so hooks are always called)
  return <ProctoringView onNavigate={setCurrentView} />;
}

// ── Proctoring sub‑component ─────────────────────────────────────────────────

interface ProctoringViewProps {
  onNavigate: (v: View) => void;
}

function ProctoringView({ onNavigate }: ProctoringViewProps) {
  const {
    isConnected,
    headPose,
    faceDetected,
    reliabilityScore,
    activities,
    cadenceData,
    sendFrame,
    sendKeystrokes,
    pushActivity,
  } = useProctoring();

  // ── Keystroke capture ──────────────────────────────────────────────────────
  const keystrokeBuffer = useRef<number[]>([]);

  // Called from CodeEditor on every keydown
  const handleEditorKeyDown = useCallback(() => {
    keystrokeBuffer.current.push(Date.now());
  }, []);

  // Copy-paste detection
  const handleEditorPaste = useCallback(
    (charCount: number) => {
      pushActivity(`Copy-Paste Detected (${charCount} chars)`, 'critical');
    },
    [pushActivity],
  );

  // Flush keystroke buffer every 3 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      if (keystrokeBuffer.current.length >= 5) {
        sendKeystrokes([...keystrokeBuffer.current]);
        keystrokeBuffer.current = [];
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [sendKeystrokes]);

  return (
    <div className="min-h-screen bg-[#0F172A] font-['Inter'] text-slate-100">
      {/* Header */}
      <header className="border-b border-slate-700 bg-[#0F172A] px-6 py-4">
        <div className="flex items-center justify-between">
          {/* Logo */}
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 bg-gradient-to-br from-[#38BDF8] to-[#0EA5E9] rounded-lg flex items-center justify-center">
              <Shield className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-slate-100">PoS</h1>
              <p className="text-xs text-slate-400">Proof of Skill</p>
            </div>
          </div>

          {/* Candidate Info */}
          <div className="flex-1 flex justify-center">
            <div className="text-center">
              <div className="text-xs text-slate-500 uppercase tracking-wider mb-1">Candidate</div>
              <div className="text-base font-medium text-slate-200">Naiteek Papriwal</div>
              <div className="text-xs text-slate-400 mt-0.5">Software Engineer Assessment</div>
            </div>
          </div>

          {/* Reliability Score — driven by backend */}
          <div>
            <ReliabilityGauge score={reliabilityScore} />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex h-[calc(100vh-89px)]">
        {/* Left Panel - Code Editor (70%) */}
        <div className="w-[70%] p-6">
          <CodeEditor onKeyDown={handleEditorKeyDown} onPaste={handleEditorPaste} />
        </div>

        {/* Right Panel - Proctoring Sidebar (30%) */}
        <div className="w-[30%] bg-[#1E293B] border-l border-slate-700 p-6 flex flex-col gap-6 overflow-y-auto">
          {/* Webcam Feed */}
          <div>
            <WebcamFeed
              sendFrame={sendFrame}
              headPose={headPose}
              faceDetected={faceDetected}
              isConnected={isConnected}
            />
          </div>

          {/* Typing Cadence */}
          <div>
            <TypingCadenceGraph
              wpm={cadenceData.wpm}
              avgWpm={cadenceData.avgWpm}
              data={cadenceData.history}
              patternStatus={cadenceData.status}
            />
          </div>

          {/* Activity Log */}
          <div className="flex-1 min-h-[300px]">
            <ActivityLog activities={activities} />
          </div>
        </div>
      </div>

      {/* View Switcher */}
      <div className="fixed bottom-6 right-6 flex gap-3">
        <button
          onClick={() => onNavigate('landing')}
          className="flex items-center gap-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg px-4 py-3 font-medium shadow-lg transition-all"
        >
          <Home className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
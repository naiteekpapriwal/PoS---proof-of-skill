import React, { useEffect, useRef, useCallback } from 'react';
import { Eye, WifiOff } from 'lucide-react';
import type { HeadPose } from '../hooks/useProctoring';

interface WebcamFeedProps {
  sendFrame: (base64: string) => void;
  headPose: HeadPose | null;
  faceDetected: boolean;
  isConnected: boolean;
}

const FRAME_INTERVAL_MS = 500; // ~2 fps

export function WebcamFeed({ sendFrame, headPose, faceDetected, isConnected }: WebcamFeedProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval>>();

  // Start webcam
  useEffect(() => {
    let stream: MediaStream | null = null;

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480, facingMode: 'user' },
          audio: false,
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        console.error('Webcam access denied:', err);
      }
    })();

    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Capture frames and send to backend
  const captureFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Strip the "data:image/jpeg;base64," prefix
    const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
    const base64 = dataUrl.split(',')[1];
    sendFrame(base64);
  }, [sendFrame]);

  useEffect(() => {
    intervalRef.current = setInterval(captureFrame, FRAME_INTERVAL_MS);
    return () => clearInterval(intervalRef.current);
  }, [captureFrame]);

  return (
    <div className="bg-[#1E293B] rounded-lg border border-slate-700 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 bg-[#0F172A] border-b border-slate-700">
        <span className="text-sm text-slate-300 font-medium">Live Proctoring</span>
        <div className="flex items-center gap-2">
          {isConnected ? (
            <>
              <div className="relative">
                <div className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse"></div>
                <div className="absolute inset-0 w-2 h-2 rounded-full bg-[#10B981] animate-ping"></div>
              </div>
              <Eye className="w-4 h-4 text-[#38BDF8]" />
              <span className="text-xs text-[#38BDF8] font-medium">Tracking Active</span>
            </>
          ) : (
            <>
              <WifiOff className="w-4 h-4 text-[#F43F5E]" />
              <span className="text-xs text-[#F43F5E] font-medium">Connecting…</span>
            </>
          )}
        </div>
      </div>

      {/* Video Feed */}
      <div className="relative aspect-[4/3] bg-black">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover mirror"
          style={{ transform: 'scaleX(-1)' }}
        />
        {/* Hidden canvas for frame capture */}
        <canvas ref={canvasRef} className="hidden" />

        {/* Recording indicator */}
        <div className="absolute top-2 left-2 flex items-center gap-2 bg-black/50 backdrop-blur-sm px-2 py-1 rounded">
          <div className="w-2 h-2 rounded-full bg-[#F43F5E] animate-pulse"></div>
          <span className="text-xs text-white font-medium">REC</span>
        </div>

        {/* Face detection badge */}
        <div className="absolute bottom-2 right-2 bg-black/50 backdrop-blur-sm px-2 py-1 rounded">
          <span
            className={`text-xs font-medium ${faceDetected ? 'text-[#38BDF8]' : 'text-[#F43F5E]'}`}
          >
            {faceDetected ? 'Face Detected ✓' : 'No Face ✗'}
          </span>
        </div>

        {/* Head pose overlay */}
        {headPose && (
          <div className="absolute top-2 right-2 bg-black/60 backdrop-blur-sm px-2 py-1.5 rounded text-xs font-mono text-slate-300 space-y-0.5">
            <div>
              Yaw{' '}
              <span className={Math.abs(headPose.yaw) > 25 ? 'text-[#F43F5E]' : 'text-[#10B981]'}>
                {headPose.yaw}°
              </span>
            </div>
            <div>
              Pitch{' '}
              <span className={Math.abs(headPose.pitch) > 20 ? 'text-[#F43F5E]' : 'text-[#10B981]'}>
                {headPose.pitch}°
              </span>
            </div>
            <div>
              Roll <span className="text-slate-400">{headPose.roll}°</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

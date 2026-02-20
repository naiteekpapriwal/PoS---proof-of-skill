import { useState, useEffect, useRef, useCallback } from 'react';

// ── Types ────────────────────────────────────────────────────────────────────

export interface Activity {
  id: string;
  time: string;
  message: string;
  type: 'warning' | 'info' | 'critical';
}

export interface HeadPose {
  yaw: number;
  pitch: number;
  roll: number;
}

export interface CadenceData {
  wpm: number;
  avgWpm: number;
  variance: number;
  status: string;
  history: { value: number }[];
}

export interface ProctoringState {
  // Connection
  isConnected: boolean;

  // Head‑pose
  headPose: HeadPose | null;
  faceDetected: boolean;
  faceCount: number;

  // Reliability
  reliabilityScore: number;

  // Activity log
  activities: Activity[];

  // Cadence
  cadenceData: CadenceData;

  // Actions
  sendFrame: (base64: string) => void;
  sendKeystrokes: (timestamps: number[]) => void;
  pushActivity: (message: string, type: Activity['type']) => void;
}

// ── Constants ────────────────────────────────────────────────────────────────

const WS_BASE = 'ws://localhost:8000';
const MAX_ACTIVITIES = 50;
const CADENCE_HISTORY_LEN = 30;
const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 16000;

// ── Hook ─────────────────────────────────────────────────────────────────────

export function useProctoring(): ProctoringState {
  // -- state --
  const [isConnected, setIsConnected] = useState(false);
  const [headPose, setHeadPose] = useState<HeadPose | null>(null);
  const [faceDetected, setFaceDetected] = useState(true);
  const [faceCount, setFaceCount] = useState(1);
  const [reliabilityScore, setReliabilityScore] = useState(100);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [cadenceData, setCadenceData] = useState<CadenceData>({
    wpm: 0,
    avgWpm: 0,
    variance: 0,
    status: 'Waiting…',
    history: Array.from({ length: CADENCE_HISTORY_LEN }, () => ({ value: 0 })),
  });

  const proctorWs = useRef<WebSocket | null>(null);
  const cadenceWs = useRef<WebSocket | null>(null);
  const reconnectDelay = useRef(RECONNECT_BASE_MS);
  const wpmSamples = useRef<number[]>([]);
  const firstFrameLogged = useRef(false);
  const firstCadenceLogged = useRef(false);
  const lastViolationTime = useRef<Record<string, number>>({});

  const VIOLATION_THROTTLE_MS = 3000; // same violation type only once per 3s

  // -- helpers --

  const pushActivity = useCallback((message: string, type: Activity['type']) => {
    const now = new Date();
    const time = now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    setActivities((prev) => [
      { id: Date.now().toString(), time, message, type },
      ...prev.slice(0, MAX_ACTIVITIES - 1),
    ]);

    // Also penalise reliability score for violations
    if (type === 'critical') {
      setReliabilityScore((prev) => Math.max(0, prev - 5));
    } else if (type === 'warning') {
      setReliabilityScore((prev) => Math.max(0, prev - 3));
    }
  }, []);

  // Categorise a violation string into a throttle key
  const getViolationCategory = (v: string): string => {
    if (v.includes('Head turned')) return 'head_turned';
    if (v.includes('Head tilted')) return 'head_tilted';
    if (v.includes('No face')) return 'no_face';
    if (v.includes('Multiple faces')) return 'multiple_faces';
    return v;
  };

  // -- WebSocket connectors --

  const connectProctor = useCallback(() => {
    try {
      const ws = new WebSocket(`${WS_BASE}/ws/proctor`);

      ws.onopen = () => {
        setIsConnected(true);
        reconnectDelay.current = RECONNECT_BASE_MS;
        pushActivity('Proctoring connected', 'info');
      };

      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data);
          if (data.type !== 'frame_result') return;

          setFaceDetected(data.face_detected);
          setFaceCount(data.face_count);
          setReliabilityScore(data.reliability_score);

          if (data.head_pose) {
            setHeadPose(data.head_pose);
          }

          // Log first successful detection
          if (data.face_detected && !firstFrameLogged.current) {
            firstFrameLogged.current = true;
            pushActivity('Webcam streaming — face detected', 'info');
          }

          // Convert violations to activity log entries (throttled)
          if (data.violations && data.violations.length > 0) {
            const now = Date.now();
            for (const v of data.violations) {
              const category = getViolationCategory(v);
              const lastTime = lastViolationTime.current[category] || 0;

              if (now - lastTime >= VIOLATION_THROTTLE_MS) {
                lastViolationTime.current[category] = now;
                const isCritical =
                  v.includes('Multiple faces') || v.includes('No face');
                pushActivity(v, isCritical ? 'critical' : 'warning');
              }
            }
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        setIsConnected(false);
        // reconnect with backoff
        const delay = reconnectDelay.current;
        reconnectDelay.current = Math.min(delay * 2, RECONNECT_MAX_MS);
        setTimeout(connectProctor, delay);
      };

      ws.onerror = () => {
        ws.close();
      };

      proctorWs.current = ws;
    } catch {
      // will reconnect on close
    }
  }, [pushActivity]);

  const connectCadence = useCallback(() => {
    try {
      const ws = new WebSocket(`${WS_BASE}/ws/cadence`);

      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data);
          if (data.type !== 'cadence_result') return;

          const wpm = data.wpm as number;
          wpmSamples.current = [
            ...wpmSamples.current.slice(-(CADENCE_HISTORY_LEN - 1)),
            wpm,
          ];

          const history = wpmSamples.current.map((v) => ({ value: v }));
          // pad front if we don't have enough samples yet
          while (history.length < CADENCE_HISTORY_LEN) {
            history.unshift({ value: 0 });
          }

          const avg =
            wpmSamples.current.length > 0
              ? Math.round(
                wpmSamples.current.reduce((a, b) => a + b, 0) /
                wpmSamples.current.length,
              )
              : 0;

          setCadenceData({
            wpm,
            avgWpm: avg,
            variance: data.variance,
            status: data.pattern_status,
            history,
          });

          // Log first cadence analysis
          if (!firstCadenceLogged.current && wpm > 0) {
            firstCadenceLogged.current = true;
            pushActivity(`Typing cadence active (${wpm} WPM)`, 'info');
          }

          if (data.is_suspicious) {
            pushActivity(
              `Suspicious typing pattern (variance ${data.variance.toFixed(1)}ms²)`,
              'critical',
            );
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        setTimeout(connectCadence, reconnectDelay.current);
      };

      ws.onerror = () => {
        ws.close();
      };

      cadenceWs.current = ws;
    } catch {
      // will reconnect
    }
  }, [pushActivity]);

  // -- lifecycle --

  useEffect(() => {
    pushActivity('Proctoring session started', 'info');
    connectProctor();
    connectCadence();

    return () => {
      proctorWs.current?.close();
      cadenceWs.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // -- public actions --

  const sendFrame = useCallback((base64: string) => {
    if (proctorWs.current?.readyState === WebSocket.OPEN) {
      proctorWs.current.send(JSON.stringify({ type: 'frame', data: base64 }));
    }
  }, []);

  const sendKeystrokes = useCallback((timestamps: number[]) => {
    if (cadenceWs.current?.readyState === WebSocket.OPEN) {
      cadenceWs.current.send(
        JSON.stringify({ type: 'keystroke', timestamps }),
      );
    }
  }, []);

  return {
    isConnected,
    headPose,
    faceDetected,
    faceCount,
    reliabilityScore,
    activities,
    cadenceData,
    sendFrame,
    sendKeystrokes,
    pushActivity,
  };
}

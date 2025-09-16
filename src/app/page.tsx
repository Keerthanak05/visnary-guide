'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { processImage } from '@/app/actions';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Logo } from '@/components/icons/logo';
import { Camera, Zap, Search, Mic, Loader2, Info, Power, PowerOff, AlertTriangle } from 'lucide-react';

type Status = 'idle' | 'initializing' | 'scanning' | 'analyzing' | 'speaking' | 'error' | 'stopped';
type Mode = 'navigation' | 'finder';

const statusInfo: Record<Status, { text: string; icon: React.ReactNode }> = {
  idle: { text: "Ready to start", icon: <Power className="h-5 w-5" /> },
  initializing: { text: "Starting camera...", icon: <Loader2 className="h-5 w-5 animate-spin" /> },
  scanning: { text: "Scanning environment...", icon: <Zap className="h-5 w-5 text-green-400" /> },
  analyzing: { text: "Analyzing...", icon: <Loader2 className="h-5 w-5 animate-spin text-accent" /> },
  speaking: { text: "Speaking...", icon: <Mic className="h-5 w-5 text-blue-400" /> },
  stopped: { text: "Paused. Press Start to resume.", icon: <PowerOff className="h-5 w-5" /> },
  error: { text: "An error occurred. Please try again.", icon: <Info className="h-5 w-5 text-destructive" /> },
};

export default function Home() {
  const [isClient, setIsClient] = useState(false);
  const [isDetecting, setIsDetecting] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const [mode, setMode] = useState<Mode>('navigation');
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  
  const webcamRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const detectionIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const { toast } = useToast();

  useEffect(() => {
    setIsClient(true);
  }, []);

  const startWebcam = useCallback(async () => {
    setStatus('initializing');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: "environment" } 
      });
      setHasCameraPermission(true);
      if (webcamRef.current) {
        webcamRef.current.srcObject = stream;
        webcamRef.current.onloadedmetadata = () => {
          setIsDetecting(true);
          setStatus('scanning');
        };
      }
    } catch (err) {
      console.error("Error accessing webcam:", err);
      setHasCameraPermission(false);
      setStatus('error');
      toast({
        variant: "destructive",
        title: "Camera Error",
        description: "Could not access the camera. Please check permissions and try again.",
      });
    }
  }, [toast]);

  const stopWebcam = useCallback(() => {
    if (detectionIntervalRef.current) {
      clearInterval(detectionIntervalRef.current);
      detectionIntervalRef.current = null;
    }
    if (webcamRef.current && webcamRef.current.srcObject) {
      const stream = webcamRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      webcamRef.current.srcObject = null;
    }
    setIsDetecting(false);
    setStatus('stopped');
  }, []);

  const captureAndProcess = useCallback(async () => {
    if (webcamRef.current && canvasRef.current && status !== 'analyzing' && status !== 'speaking') {
      setStatus('analyzing');
      
      const video = webcamRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      context?.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);
      
      const photoDataUri = canvas.toDataURL('image/jpeg');
      
      const result = await processImage({ photoDataUri });
      
      if (result.error) {
        console.error(result.error);
        setStatus('error');
        toast({
          variant: "destructive",
          title: "Analysis Error",
          description: "Could not analyze the image.",
        });
      } else if (result.audioDataUri && audioRef.current) {
        audioRef.current.src = result.audioDataUri;
        audioRef.current.play();
        setStatus('speaking');
      } else {
        setStatus(isDetecting ? 'scanning' : 'stopped');
      }
    }
  }, [status, toast, isDetecting]);

  useEffect(() => {
    if (isDetecting && mode === 'navigation') {
      captureAndProcess(); // Initial capture
      detectionIntervalRef.current = setInterval(captureAndProcess, 5000); // Capture every 5 seconds
    } else {
      if (detectionIntervalRef.current) {
        clearInterval(detectionIntervalRef.current);
        detectionIntervalRef.current = null;
      }
    }

    return () => {
      if (detectionIntervalRef.current) {
        clearInterval(detectionIntervalRef.current);
      }
    };
  }, [isDetecting, mode, captureAndProcess]);
  
  useEffect(() => {
    if(audioRef.current) {
      const handleAudioEnd = () => {
        setStatus(isDetecting ? 'scanning' : 'stopped');
      };
      audioRef.current.addEventListener('ended', handleAudioEnd);
      return () => audioRef.current?.removeEventListener('ended', handleAudioEnd);
    }
  }, [isDetecting]);

  const handleToggleDetection = () => {
    if (isDetecting) {
      stopWebcam();
    } else {
      startWebcam();
    }
  };

  useEffect(() => {
    return () => {
      stopWebcam();
    };
  }, [stopWebcam]);

  if (!isClient) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center bg-background p-4">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  const CurrentStatus = statusInfo[status];

  return (
    <main className="flex min-h-screen w-full flex-col items-center justify-center bg-background p-4 sm:p-6 lg:p-8">
      <Card className="w-full max-w-2xl shadow-2xl border-2 border-primary/20">
        <CardHeader className="flex flex-row items-center justify-between">
          <Logo />
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="aspect-video w-full bg-muted rounded-lg overflow-hidden relative border">
            <video
              ref={webcamRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />
            {hasCameraPermission === false && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 text-primary-foreground p-4">
                 <Alert variant="destructive" className="max-w-md">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Camera Access Denied</AlertTitle>
                  <AlertDescription>
                    Visionary Guide needs camera access to work. Please grant permission in your browser settings.
                  </AlertDescription>
                </Alert>
              </div>
            )}
            {!isDetecting && status !== 'initializing' && hasCameraPermission !== false && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 text-primary-foreground p-4">
                <Camera className="h-16 w-16 mb-4 opacity-70" />
                <p className="text-center font-semibold">Camera is off</p>
                <p className="text-center text-sm text-muted-foreground">Press "Start Visionary Guide" to begin</p>
              </div>
            )}
            <div className="absolute bottom-2 left-2 bg-black/60 text-white px-3 py-1.5 rounded-full text-sm flex items-center gap-2 shadow-lg">
              {CurrentStatus.icon}
              <span className="font-medium">{CurrentStatus.text}</span>
            </div>
          </div>

          {hasCameraPermission === false && (
             <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Camera Access Required</AlertTitle>
              <AlertDescription>
                Please allow camera access in your browser settings to use this feature. The application will not work correctly without it.
              </AlertDescription>
            </Alert>
          )}

          <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)} className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="navigation">
                <Zap className="mr-2 h-4 w-4" /> Navigation
              </TabsTrigger>
              <TabsTrigger value="finder" disabled>
                <Search className="mr-2 h-4 w-4" /> Object Finder
              </TabsTrigger>
            </TabsList>
            <TabsContent value="navigation" className="mt-4 text-sm text-muted-foreground">
              <p>In Navigation Mode, the app continuously scans your surroundings and announces potential obstacles and important objects to help you move safely.</p>
            </TabsContent>
            <TabsContent value="finder" className="mt-4 space-y-2">
                <p className="text-sm text-muted-foreground">
                    This feature is coming soon! In the future, you will be able to search for specific objects in your environment.
                </p>
            </TabsContent>
          </Tabs>

        </CardContent>
        <CardFooter className="flex flex-col gap-4">
          <Button
            onClick={handleToggleDetection}
            className="w-full text-lg py-7"
            size="lg"
            variant={isDetecting ? "destructive" : "default"}
            disabled={status === 'initializing' || hasCameraPermission === false}
          >
            {isDetecting ? (
              <>
                <PowerOff className="mr-2 h-5 w-5" /> Stop
              </>
            ) : (
              <>
                <Power className="mr-2 h-5 w-5" /> Start Visionary Guide
              </>
            )}
          </Button>
          <audio ref={audioRef} className="hidden" />
        </CardFooter>
      </Card>
      <footer className="mt-8 text-center text-xs text-muted-foreground">
        <p>Visionary Guide &copy; {new Date().getFullYear()}. For assistance purposes only.</p>
      </footer>
    </main>
  );
}

'use client';

import { useState, useRef, useEffect, useCallback, ChangeEvent } from 'react';
import { processImage } from '@/app/actions';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Logo } from '@/components/icons/logo';
import { Camera, Zap, Search, Mic, Loader2, Info, Power, PowerOff, AlertTriangle, Upload, FileText, Bot, ShieldAlert } from 'lucide-react';
import Image from 'next/image';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';

type Status = 'idle' | 'initializing' | 'scanning' | 'analyzing' | 'speaking' | 'error' | 'stopped';
type Mode = 'navigation' | 'finder';

interface AnalysisResult {
  summary: string;
  objects: { name: string; description: string, isObstacle: boolean }[];
  prioritizedObjects?: { label: string; reason: string }[];
}

const statusInfo: Record<Status, { text: string; icon: React.ReactNode }> = {
  idle: { text: "Ready", icon: <Power className="h-5 w-5" /> },
  initializing: { text: "Starting camera...", icon: <Loader2 className="h-5 w-5 animate-spin" /> },
  scanning: { text: "Scanning...", icon: <Zap className="h-5 w-5 text-green-400" /> },
  analyzing: { text: "Analyzing...", icon: <Loader2 className="h-5 w-5 animate-spin text-accent" /> },
  speaking: { text: "Speaking...", icon: <Mic className="h-5 w-5 text-blue-400" /> },
  stopped: { text: "Paused", icon: <PowerOff className="h-5 w-5" /> },
  error: { text: "Error", icon: <Info className="h-5 w-5 text-destructive" /> },
};

export default function Home() {
  const [isClient, setIsClient] = useState(false);
  const [isDetecting, setIsDetecting] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const [mode, setMode] = useState<Mode>('navigation');
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [kannadaAudioUri, setKannadaAudioUri] = useState<string | null>(null);

  const webcamRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const kannadaAudioRef = useRef<HTMLAudioElement>(null);
  const detectionIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { toast } = useToast();

  useEffect(() => {
    setIsClient(true);
  }, []);

  const startWebcam = useCallback(async () => {
    if (isDetecting) return;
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
  }, [toast, isDetecting]);

  const stopWebcam = useCallback(() => {
    setAnalysisResult(null);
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

  const processSingleImage = useCallback(async (imageDataUri: string) => {
    if (status === 'analyzing' || status === 'speaking') return;
    setStatus('analyzing');
    setAnalysisResult(null);
    setKannadaAudioUri(null);

    const result = await processImage({ photoDataUri: imageDataUri });

    if (result.error) {
      console.error(result.error);
      setStatus('error');
      toast({
        variant: "destructive",
        title: "Analysis Error",
        description: "Could not analyze the image.",
      });
      setStatus(isDetecting ? 'scanning' : (mode === 'finder' ? 'idle' : 'stopped'));
    } else if (result.audioDataUri && audioRef.current) {
      setAnalysisResult({ summary: result.summary!, objects: result.objects!, prioritizedObjects: result.prioritizedObjects });
      if (result.kannadaAudioDataUri) {
        setKannadaAudioUri(result.kannadaAudioDataUri);
      }
      audioRef.current.src = result.audioDataUri;
      audioRef.current.play();
      setStatus('speaking');
    } else {
       setStatus(isDetecting ? 'scanning' : (mode === 'finder' ? 'idle' : 'stopped'));
    }
  }, [status, toast, isDetecting, mode]);


  const captureAndProcess = useCallback(async () => {
    if (webcamRef.current && canvasRef.current && status !== 'analyzing' && status !== 'speaking') {
      const video = webcamRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      context?.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);
      const photoDataUri = canvas.toDataURL('image/jpeg');
      await processSingleImage(photoDataUri);
    }
  }, [status, processSingleImage]);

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
    const currentAudioRef = audioRef.current;
    const currentKannadaAudioRef = kannadaAudioRef.current;

    const handleEnglishAudioEnd = () => {
      if (kannadaAudioUri && currentKannadaAudioRef) {
        currentKannadaAudioRef.src = kannadaAudioUri;
        currentKannadaAudioRef.play();
      } else {
        const newStatus = isDetecting ? 'scanning' : (mode === 'finder' ? 'idle' : 'stopped');
        setStatus(newStatus);
      }
    };
    
    const handleKannadaAudioEnd = () => {
       const newStatus = isDetecting ? 'scanning' : (mode === 'finder' ? 'idle' : 'stopped');
       setStatus(newStatus);
    };

    if (currentAudioRef) {
      currentAudioRef.addEventListener('ended', handleEnglishAudioEnd);
    }
    if(currentKannadaAudioRef) {
      currentKannadaAudioRef.addEventListener('ended', handleKannadaAudioEnd);
    }

    return () => {
      if (currentAudioRef) {
        currentAudioRef.removeEventListener('ended', handleEnglishAudioEnd);
      }
      if (currentKannadaAudioRef) {
        currentKannadaAudioRef.removeEventListener('ended', handleKannadaAudioEnd);
      }
    };
  }, [isDetecting, mode, kannadaAudioUri]);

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

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUri = e.target?.result as string;
        setUploadedImage(dataUri);
        setAnalysisResult(null);
        setStatus('idle');
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAnalyzeUploadedImage = () => {
    if (uploadedImage) {
      processSingleImage(uploadedImage);
    }
  };

  useEffect(() => {
    // When switching modes, stop camera and clear uploaded image
    stopWebcam();
    setUploadedImage(null);
    setAnalysisResult(null);
    setStatus('idle');
  }, [mode, stopWebcam]);


  if (!isClient) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center bg-background p-4">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  const CurrentStatus = statusInfo[status];

  const renderImagePreview = () => {
    if (mode === 'finder' && uploadedImage) {
      return <Image src={uploadedImage} alt="Uploaded preview" layout="fill" objectFit="contain" />;
    }
    if (mode === 'navigation' && isDetecting) {
      return (
        <video
          ref={webcamRef}
          autoPlay
          playsInline
          muted
          className="h-full w-full object-cover"
        />
      );
    }

    // Placeholder for finder mode or if camera is off in nav mode
    const Icon = mode === 'finder' ? Upload : Camera;
    const title = mode === 'finder' ? 'Upload an Image' : 'Camera is off';
    const description = mode === 'finder' ? 'Select a photo from your device to analyze' : 'Press "Start Navigation" to begin';

    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 text-primary-foreground p-4">
        <Icon className="h-16 w-16 mb-4 opacity-70" />
        <p className="text-center font-semibold">{title}</p>
        <p className="text-center text-sm text-muted-foreground">{description}</p>
      </div>
    );
  };

  const renderAnalysisResult = () => {
    if (status === 'analyzing') {
      return (
        <div className="space-y-4">
           <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin" />
              <h3 className="text-lg font-semibold">Analyzing Scene...</h3>
          </div>
          <p className="text-muted-foreground">The AI is processing the image. Please wait a moment.</p>
        </div>
      );
    }

    if (!analysisResult) {
      return (
         <div className="flex flex-col items-center justify-center text-center text-muted-foreground h-full">
            <Bot className="h-12 w-12 mb-4"/>
            <p className="font-medium">Analysis will appear here</p>
            <p className="text-sm">
                {mode === 'navigation' ? "What's detected in your environment will be shown here." : "Upload an image and the analysis will be displayed."}
            </p>
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <div>
            <div className="flex items-center gap-3 mb-2">
                <FileText className="h-5 w-5" />
                <h3 className="text-lg font-semibold">Scene Summary</h3>
            </div>
            <p className="text-muted-foreground">{analysisResult.summary}</p>
        </div>
        
        {analysisResult.prioritizedObjects && analysisResult.prioritizedObjects.length > 0 && (
          <div>
            <h4 className="text-md font-semibold mb-2 flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-amber-500" /> Prioritized for You</h4>
            <ScrollArea className="h-24">
                <div className="space-y-3">
                {analysisResult.prioritizedObjects.map((obj, index) => (
                    <div key={index} className="flex gap-3 items-start">
                        <Badge variant="default" className="whitespace-nowrap h-min mt-1 capitalize">{obj.label}</Badge>
                        <p className="text-sm text-muted-foreground">{obj.reason}</p>
                    </div>
                ))}
                </div>
            </ScrollArea>
          </div>
        )}

        {analysisResult.objects && analysisResult.objects.length > 0 && (
          <div>
            <h4 className="text-md font-semibold mb-2">All Detected Objects</h4>
            <ScrollArea className="h-40">
                <div className="space-y-2">
                {analysisResult.objects.map((obj, index) => (
                    <div key={index} className="flex gap-2 items-start">
                        <Badge variant={obj.isObstacle ? "destructive" : "secondary"} className="whitespace-nowrap h-min mt-1 capitalize">{obj.name}</Badge>
                        <p className="text-sm text-muted-foreground">{obj.description}</p>
                    </div>
                ))}
                </div>
            </ScrollArea>
          </div>
        )}

      </div>
    );
  };


  return (
    <main className="flex min-h-screen w-full flex-col items-center justify-center bg-background p-4 sm:p-6 lg:p-8">
      <Card className="w-full max-w-4xl shadow-2xl border-2 border-primary/20 grid grid-cols-1 md:grid-cols-2 md:gap-6">
        <div className="flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between">
            <Logo />
          </CardHeader>
          <CardContent className="space-y-6 flex-grow flex flex-col">
            <div className="aspect-video w-full bg-muted rounded-lg overflow-hidden relative border">
              {renderImagePreview()}
              <canvas ref={canvasRef} className="hidden" />
              {hasCameraPermission === false && mode === 'navigation' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 text-primary-foreground p-4">
                  <Alert variant="destructive" className="max-w-md">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>Camera Access Denied</AlertTitle>
                    <AlertDescription>
                      Visionary Guide needs camera access for Navigation mode. You can grant access in your browser settings or use the Object Finder mode.
                    </AlertDescription>
                  </Alert>
                </div>
              )}
               {(status !== 'idle' && status !== 'stopped') && (
                <div className="absolute bottom-2 left-2 bg-black/60 text-white px-3 py-1.5 rounded-full text-sm flex items-center gap-2 shadow-lg">
                  {CurrentStatus.icon}
                  <span className="font-medium">{CurrentStatus.text}</span>
                </div>
              )}
            </div>

            <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)} className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="navigation">
                  <Zap className="mr-2 h-4 w-4" /> Navigation
                </TabsTrigger>
                <TabsTrigger value="finder">
                  <Search className="mr-2 h-4 w-4" /> Object Finder
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </CardContent>
          <CardFooter className="flex flex-col gap-4">
            {mode === 'navigation' && (
              <Button
                onClick={handleToggleDetection}
                className="w-full text-lg py-7"
                size="lg"
                variant={isDetecting ? "destructive" : "default"}
                disabled={status === 'initializing' || hasCameraPermission === false}
              >
                {isDetecting ? (
                  <>
                    <PowerOff className="mr-2 h-5 w-5" /> Stop Navigation
                  </>
                ) : (
                  <>
                    <Power className="mr-2 h-5 w-5" /> Start Navigation
                  </>
                )}
              </Button>
            )}
            {mode === 'finder' && (
              <>
                <Input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                />
                <Button onClick={() => fileInputRef.current?.click()} className="w-full" variant="outline">
                    <Upload className="mr-2 h-4 w-4" /> {uploadedImage ? "Change Image" : "Choose Image"}
                </Button>
                <Button
                  onClick={handleAnalyzeUploadedImage}
                  className="w-full text-lg py-7"
                  size="lg"
                  disabled={!uploadedImage || status === 'analyzing' || status === 'speaking'}
                >
                  <Search className="mr-2 h-5 w-5" /> Analyze Uploaded Image
                </Button>
              </>
            )}
            <audio ref={audioRef} className="hidden" />
            <audio ref={kannadaAudioRef} className="hidden" />
          </CardFooter>
        </div>
        <div className="flex flex-col border-t md:border-t-0 md:border-l border-border/50">
           <CardHeader>
               <h2 className="text-xl font-semibold tracking-tight">Analysis & Details</h2>
           </CardHeader>
           <CardContent className="flex-grow">
             {renderAnalysisResult()}
           </CardContent>
           <CardFooter className="text-xs text-muted-foreground">
              <p>Results are generated by AI and may not be 100% accurate.</p>
           </CardFooter>
        </div>
      </Card>
      <footer className="mt-8 text-center text-xs text-muted-foreground">
        <p>Visionary Guide &copy; {new Date().getFullYear()}. For assistance purposes only.</p>
      </footer>
    </main>
  );
}

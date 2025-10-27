import React, { useState, useEffect, useRef } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Camera, Clock, Shield, Pill, CheckCircle, XCircle, AlertCircle } from 'lucide-react';

// Types for API responses
interface DispenseSchedule {
  chamber: number;
  times: string[];
}

interface FacialRecognitionResponse {
  success: boolean;
  message: string;
}

const Healix: React.FC = () => {
  // Medicine scheduling state
  const [selectedChamber, setSelectedChamber] = useState<number>(0);
  const [dosesPerDay, setDosesPerDay] = useState<number>(1);
  const [doseTimes, setDoseTimes] = useState<string[]>(['08:00:00']);
  const [currentSchedule, setCurrentSchedule] = useState<DispenseSchedule | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Facial recognition state
  const [secretCode, setSecretCode] = useState('0000');
  const [webcamStream, setWebcamStream] = useState<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [recognitionStatus, setRecognitionStatus] = useState<string>('Ready to capture');
  const [isRecognizing, setIsRecognizing] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { toast } = useToast();

  // Load current schedule on component mount
  useEffect(() => {
    fetchCurrentSchedule();
  }, []);

  // Attach stream to video element after render
  useEffect(() => {
    const video = videoRef.current;
    if (!webcamStream || !video) return;

    video.srcObject = webcamStream;
    video.muted = true;
    video.playsInline = true;
    video.autoplay = true;
    video.controls = false;

    const tryPlay = async () => {
      try {
        await video.play();
      } catch (err) {
        // play may fail due to autoplay policy; user interaction usually resolves it
        console.warn('[camera effect] play() failed', err);
      }
    };

    const onCanPlay = () => {
      const w = video.videoWidth;
      const h = video.videoHeight;
      console.log('[camera effect] canplay dims', { w, h, readyState: video.readyState });
      if (w > 0 && h > 0) setRecognitionStatus('Camera preview active');
    };

    video.addEventListener('canplay', onCanPlay);
    void tryPlay();

    // monitor track end
    const trackHandlers: Array<() => void> = [];
    webcamStream.getVideoTracks().forEach((t) => {
      const onEnd = () => {
        console.warn('[camera effect] video track ended');
        setRecognitionStatus('Camera stopped');
        setWebcamStream(null);
      };
      t.addEventListener('ended', onEnd);
      trackHandlers.push(() => t.removeEventListener('ended', onEnd));
    });

    return () => {
      video.removeEventListener('canplay', onCanPlay);
      trackHandlers.forEach(h => h());
    };
  }, [webcamStream]);

  // Handle webcam cleanup when component unmounts or stream changes
  useEffect(() => {
    return () => {
      if (webcamStream) {
        webcamStream.getTracks().forEach(track => track.stop());
      }
    };
    // Note: explicit dependency on webcamStream is intentional to stop tracks if stream reference changes
  }, [webcamStream]);

  // Fetch current dispense schedule
  const fetchCurrentSchedule = async () => {
    try {
      const response = await fetch('http://localhost:5000/api/dispense/get');
      if (response.ok) {
        const schedule = await response.json();
        setCurrentSchedule(schedule);
        if (schedule.chamber !== undefined) {
          setSelectedChamber(schedule.chamber);
        }
        if (schedule.times && schedule.times.length > 0) {
          setDosesPerDay(schedule.times.length);
          setDoseTimes(schedule.times);
        }
      }
    } catch (error) {
      console.log('Backend not available - using default values');
    }
  };

  // Handle doses per day change
  const handleDosesPerDayChange = (newDoses: number) => {
    setDosesPerDay(newDoses);
    const newTimes = Array.from({ length: newDoses }, (_, i) => {
      if (i < doseTimes.length) return doseTimes[i];
      const hour = Math.floor((24 / newDoses) * i) + 8;
      return `${hour.toString().padStart(2, '0')}:00:00`;
    });
    setDoseTimes(newTimes);
  };

  // Update specific dose time
  const updateDoseTime = (index: number, time: string) => {
    const newTimes = [...doseTimes];
    newTimes[index] = time;
    setDoseTimes(newTimes);
  };

  // Submit medicine schedule
  const submitSchedule = async () => {
    setIsSubmitting(true);
    try {
      const payload = { chamber: selectedChamber, times: doseTimes };
      const response = await fetch('http://localhost:5000/api/dispense/set', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (response.ok) {
        toast({
          title: "Schedule Updated",
          description: `Medicine schedule set for chamber ${selectedChamber}`,
          className: "bg-success text-success-foreground",
        });
        await fetchCurrentSchedule();
      } else {
        throw new Error('Failed to update schedule');
      }
    } catch (error) {
      toast({
        title: "Connection Error",
        description: "Could not connect to medicine dispenser. Please check connection.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Start webcam - only obtain stream and set state
  const startWebcam = async () => {
    console.log('[camera] startWebcam clicked');

    setCapturedImage(null);

    if (webcamStream) {
      setRecognitionStatus('Camera already active');
      return;
    }

    if (secretCode !== '0000') {
      setRecognitionStatus('Invalid secret code');
      toast({
        title: "Access Denied",
        description: "Invalid secret code provided",
        variant: "destructive",
      });
      return;
    }

    const tryStart = async (constraints: MediaStreamConstraints) => {
      console.log('[camera] getUserMedia constraints', constraints);
      return await navigator.mediaDevices.getUserMedia(constraints);
    };

    try {
      let stream: MediaStream;
      try {
        stream = await tryStart({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: { ideal: 'user' },
          },
        });
      } catch (e1) {
        console.warn('[camera] ideal constraints failed, falling back', e1);
        stream = await tryStart({ video: true });
      }

      console.log('[camera] stream obtained', {
        videoTracks: stream.getVideoTracks().length,
        audioTracks: stream.getAudioTracks().length,
      });

      // Only set state here. Attachment to video happens in effect above.
      setWebcamStream(stream);
      setRecognitionStatus('Camera ready - click capture');
    } catch (error) {
      console.error('[camera] Camera error', error);
      setRecognitionStatus('Camera access denied');
      toast({
        title: "Camera Error",
        description: "Unable to access camera. Please grant permission.",
        variant: "destructive",
      });
    }
  };

  // Capture image from webcam
  const captureImage = () => {
    if (!videoRef.current || !canvasRef.current || !webcamStream) return;

    const canvas = canvasRef.current;
    const video = videoRef.current;
    const context = canvas.getContext('2d');
    if (!context) return;

    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    const imageData = canvas.toDataURL('image/jpeg', 0.8);
    setCapturedImage(imageData);
    setRecognitionStatus('Image captured - processing...');

    processFacialRecognition(imageData);
  };

  // Process facial recognition
  const processFacialRecognition = async (imageData: string) => {
    setIsRecognizing(true);
    setRecognitionStatus('Recognizing...');

    try {
      const response = await fetch('http://localhost:5000/api/facial-recognition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: imageData, secretCode }),
      });

      const result: FacialRecognitionResponse = await response.json();

      if (result.success) {
        setRecognitionStatus('Access granted');
        toast({
          title: "Recognition Successful",
          description: result.message || "Access granted",
          className: "bg-success text-success-foreground",
        });
      } else {
        setRecognitionStatus('Recognition failed');
        toast({
          title: "Recognition Failed",
          description: result.message || "Face not recognized",
          variant: "destructive",
        });
      }
    } catch (error) {
      setRecognitionStatus('Connection error');
      toast({
        title: "Connection Error",
        description: "Could not connect to recognition service",
        variant: "destructive",
      });
    } finally {
      setIsRecognizing(false);
    }
  };

  // Stop webcam
  const stopWebcam = () => {
    if (webcamStream) {
      webcamStream.getTracks().forEach(track => track.stop());
      setWebcamStream(null);
    }
    setCapturedImage(null);
    setRecognitionStatus('Ready to capture');
  };

  const getStatusIcon = () => {
    if (recognitionStatus.includes('granted')) return <CheckCircle className="w-5 h-5 text-success" />;
    if (recognitionStatus.includes('failed') || recognitionStatus.includes('denied') || recognitionStatus.includes('error')) 
      return <XCircle className="w-5 h-5 text-destructive" />;
    if (recognitionStatus.includes('Recognizing')) return <AlertCircle className="w-5 h-5 text-warning animate-pulse" />;
    return <Shield className="w-5 h-5 text-muted-foreground" />;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-medical-light to-background p-4">
      <div className="container mx-auto max-w-6xl">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-primary to-primary-glow rounded-2xl mb-4 shadow-lg">
            <Pill className="w-8 h-8 text-primary-foreground" />
          </div>
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Medicine Dispenser Control Panel
          </h1>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            Securely schedule medicine doses and manage access with facial recognition
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Medicine Scheduling Section */}
          <Card className="shadow-lg border-0 bg-card/80 backdrop-blur-sm">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <Clock className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <CardTitle>Medicine Scheduling</CardTitle>
                  <CardDescription>
                    Configure dosing times for your medication
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {currentSchedule && (
                <div className="p-4 bg-medical-light rounded-lg border border-border/50">
                  <h4 className="font-medium text-sm text-foreground mb-2">Current Schedule</h4>
                  <div className="text-sm text-muted-foreground">
                    <p>Chamber: {currentSchedule.chamber}</p>
                    <p>Times: {currentSchedule.times.join(', ')}</p>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="chamber">Medicine Chamber</Label>
                <Select value={selectedChamber.toString()} onValueChange={(value) => setSelectedChamber(parseInt(value))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Chamber 0 (Active)</SelectItem>
                    <SelectItem value="1" disabled>Chamber 1 (Disabled)</SelectItem>
                    <SelectItem value="2" disabled>Chamber 2 (Disabled)</SelectItem>
                    <SelectItem value="3" disabled>Chamber 3 (Disabled)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="doses">Doses per Day</Label>
                <Input
                  id="doses"
                  type="number"
                  min="1"
                  max="8"
                  value={dosesPerDay}
                  onChange={(e) => handleDosesPerDayChange(parseInt(e.target.value) || 1)}
                  className="w-full"
                />
              </div>

              <div className="space-y-3">
                <Label>Dose Times</Label>
                {doseTimes.map((time, index) => (
                  <div key={index} className="flex items-center gap-3">
                    <span className="text-sm font-medium text-muted-foreground w-16">
                      Dose {index + 1}:
                    </span>
                    <Input
                      type="time"
                      step="1"
                      value={time}
                      onChange={(e) => updateDoseTime(index, e.target.value + ':00')}
                      className="flex-1"
                    />
                  </div>
                ))}
              </div>

              <Button 
                onClick={submitSchedule} 
                disabled={isSubmitting || selectedChamber !== 0}
                className="w-full bg-gradient-to-r from-primary to-primary-glow hover:shadow-lg transition-all duration-300"
              >
                {isSubmitting ? 'Updating...' : 'Update Schedule'}
              </Button>
            </CardContent>
          </Card>

          {/* Facial Recognition Section */}
          <Card className="shadow-lg border-0 bg-card/80 backdrop-blur-sm">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="p-2 bg-accent/10 rounded-lg">
                  <Camera className="w-5 h-5 text-accent" />
                </div>
                <div>
                  <CardTitle>Facial Recognition</CardTitle>
                  <CardDescription>
                    Secure access verification system
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
                {getStatusIcon()}
                <span className="text-sm font-medium">{recognitionStatus}</span>
              </div>

              <div className="space-y-2">
                <Label htmlFor="secret">Security Code</Label>
                <Input
                  id="secret"
                  type="password"
                  value={secretCode}
                  onChange={(e) => setSecretCode(e.target.value)}
                  placeholder="Enter security code"
                  className="w-full"
                />
              </div>

              <div className="space-y-4">
                {!webcamStream ? (
                  <Button onClick={startWebcam} variant="outline" className="w-full">
                    <Camera className="w-4 h-4 mr-2" />
                    Start Camera
                  </Button>
                ) : (
                  <div className="space-y-3">
                    <div className="relative bg-muted rounded-lg overflow-hidden">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-48 object-cover bg-black"
                      />
                      {capturedImage && (
                        <div className="absolute inset-0 bg-black/80 flex items-center justify-center">
                          <img 
                            src={capturedImage} 
                            alt="Captured" 
                            className="max-w-full max-h-full object-contain"
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex gap-2">
                      <Button 
                        onClick={captureImage} 
                        disabled={isRecognizing}
                        className="flex-1 bg-gradient-to-r from-accent to-accent-foreground"
                      >
                        {isRecognizing ? 'Processing...' : 'Capture & Recognize'}
                      </Button>
                      <Button onClick={stopWebcam} variant="outline">
                        Stop
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              <canvas ref={canvasRef} className="hidden" />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default Healix;

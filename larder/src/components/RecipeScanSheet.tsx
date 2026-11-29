import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Loader2, X } from 'lucide-react';
import { AisleCategory, RecipeCategory } from '../types/recipe';

export interface ScannedRecipeData {
  title: string;
  category: RecipeCategory;
  prepMinutes: number;
  servings: number;
  bookPage: string;
  notes: string;
  ingredients: Array<{
    quantity: number | null;
    unit: string;
    name: string;
    aisle: AisleCategory;
  }>;
}

interface RecipeScanSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onExtracted: (data: ScannedRecipeData) => void;
}

function compressVideoFrame(video: HTMLVideoElement): string {
  const maxW = 1280;
  const vw = video.videoWidth || 1280;
  const vh = video.videoHeight || 960;
  const scale = vw > maxW ? maxW / vw : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vw * scale);
  canvas.height = Math.round(vh * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85);
}

function compressFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 1280;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const RecipeScanSheet: React.FC<RecipeScanSheetProps> = ({
  isOpen,
  onClose,
  onExtracted,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraStatus, setCameraStatus] = useState<'starting' | 'ready' | 'unavailable'>('starting');
  const [cameraError, setCameraError] = useState('');
  const [capturedPreview, setCapturedPreview] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraStatus('unavailable');
      setCameraError('Live camera preview is unavailable here. Use Take or Choose Photo below.');
      return;
    }

    setCameraStatus('starting');
    setCameraError('');
    stopCamera();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraStatus('ready');
    } catch {
      setCameraStatus('unavailable');
      setCameraError(
        'Camera permission was declined or no camera was detected. You can still take or choose a photo below.'
      );
    }
  }, [stopCamera]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }
    setCapturedPreview('');
    setScanError('');
    setScanning(false);
    startCamera();

    return () => {
      stopCamera();
    };
  }, [isOpen, startCamera, stopCamera]);

  if (!isOpen) return null;

  const extractRecipeFromImage = async (dataUrl: string) => {
    setCapturedPreview(dataUrl);
    setScanning(true);
    setScanError('');
    stopCamera();

    try {
      const res = await fetch('/api/recipe-scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: dataUrl }),
      });

      const body = (await res.json()) as Partial<ScannedRecipeData> & { error?: string };
      if (!res.ok) {
        throw new Error(body.error || 'Could not read that recipe photo.');
      }

      const data: ScannedRecipeData = {
        title: body.title || 'Scanned Recipe',
        category: body.category || 'Dinner',
        prepMinutes: body.prepMinutes || 30,
        servings: body.servings || 2,
        bookPage: body.bookPage || '',
        notes: body.notes || '',
        ingredients: Array.isArray(body.ingredients) ? body.ingredients : [],
      };

      onExtracted(data);
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : 'Something went wrong while reading the recipe photo.'
      );
    } finally {
      setScanning(false);
    }
  };

  const handleCaptureFrame = () => {
    if (!videoRef.current || cameraStatus !== 'ready') return;
    const dataUrl = compressVideoFrame(videoRef.current);
    if (!dataUrl) return;
    extractRecipeFromImage(dataUrl);
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressFileToDataUrl(file);
      extractRecipeFromImage(dataUrl);
    } catch {
      setScanError('Could not read the selected photo.');
    } finally {
      e.target.value = '';
    }
  };

  const handleRetry = () => {
    setCapturedPreview('');
    setScanError('');
    startCamera();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="recipe-scan-title"
    >
      <div
        className="w-full sm:max-w-lg max-h-[92vh] flex flex-col bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-[#E2E6E1] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 bg-[#D4DBD3] rounded-full" />
        </div>

        <div className="px-5 py-3.5 border-b border-[#EFF2EE] flex items-center justify-between gap-4">
          <div>
            <h2 id="recipe-scan-title" className="font-display text-xl font-bold text-[#141915]">
              Scan Recipe Page
            </h2>
            <p className="text-xs text-[#5E675F]">
              Snap a cookbook page or handwritten note to pull the ingredients automatically
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5E675F] hover:bg-[#F3F6F3] cursor-pointer"
            aria-label="Close recipe scanner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="relative aspect-[3/4] sm:aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#141915] border border-[#DCE2DB] flex items-center justify-center">
            {capturedPreview ? (
              <img
                src={capturedPreview}
                alt="Captured recipe page"
                className="w-full h-full object-cover"
              />
            ) : cameraStatus === 'unavailable' ? (
              <div className="p-6 text-center text-white/85 space-y-3">
                <Camera className="w-10 h-10 mx-auto opacity-75" />
                <p className="text-sm leading-relaxed max-w-xs mx-auto">{cameraError}</p>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="w-full h-full object-cover"
                />
                {cameraStatus === 'starting' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#141915]/80 text-white">
                    <Loader2 className="w-6 h-6 animate-spin" />
                    <span className="text-xs font-medium">Opening camera...</span>
                  </div>
                )}
              </>
            )}

            {scanning && (
              <div className="absolute inset-0 bg-black/55 backdrop-blur-xs flex flex-col items-center justify-center gap-2.5 text-white px-6 text-center">
                <Loader2 className="w-7 h-7 animate-spin text-[#A7D7B8]" />
                <p className="text-sm font-semibold">Reading recipe & extracting ingredients...</p>
                <p className="text-xs text-white/75">
                  Parsing quantities, units, and grocery aisles
                </p>
              </div>
            )}
          </div>

          {scanError && (
            <div className="p-3.5 rounded-xl bg-[#FDF2F2] border border-[#F2C6C4] text-sm text-[#8C2F2B]">
              {scanError}
            </div>
          )}
        </div>

        <div className="p-4 sm:p-5 border-t border-[#E6EAE5] bg-[#FAFBFA] flex flex-wrap items-center gap-2.5 pb-safe">
          {!capturedPreview ? (
            <>
              <label className="min-h-[48px] px-4 rounded-xl border border-[#D7DDD6] bg-white hover:bg-[#F3F6F3] text-sm font-semibold text-[#141915] inline-flex items-center justify-center gap-2 cursor-pointer">
                <ImagePlus className="w-4 h-4 text-[#1B5E3F]" />
                <span>{cameraStatus === 'ready' ? 'Photo' : 'Take / Choose Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFilePick}
                  className="sr-only"
                />
              </label>

              {cameraStatus === 'ready' && (
                <button
                  type="button"
                  onClick={handleCaptureFrame}
                  disabled={scanning}
                  className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#1B5E3F] text-white text-sm font-semibold hover:bg-[#164D33] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Camera className="w-4 h-4" />
                  <span>Capture Recipe Page</span>
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={handleRetry}
              disabled={scanning}
              className="w-full min-h-[48px] px-4 rounded-xl border border-[#D7DDD6] bg-white hover:bg-[#F3F6F3] text-sm font-semibold text-[#141915] cursor-pointer disabled:opacity-60"
            >
              Retake Photo
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

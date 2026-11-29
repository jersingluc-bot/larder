import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, ImagePlus, Loader2, RefreshCw, RotateCcw, X } from 'lucide-react';
import { ShoppingListEntry } from '../types/recipe';

interface MatchedItemResult {
  key: string;
  detectedAs: string;
  confidence: 'high' | 'medium';
}

interface CupboardScannerSheetProps {
  isOpen: boolean;
  activeEntries: ShoppingListEntry[];
  onClose: () => void;
  onMarkItemsInCupboard: (keys: string[]) => void;
  onRestoreItemToList: (key: string) => void;
}

function compressVideoFrame(video: HTMLVideoElement): string {
  const maxW = 960;
  const vw = video.videoWidth || 1280;
  const vh = video.videoHeight || 720;
  const scale = vw > maxW ? maxW / vw : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vw * scale);
  canvas.height = Math.round(vh * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.8);
}

function compressFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 960;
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
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const CupboardScannerSheet: React.FC<CupboardScannerSheetProps> = ({
  isOpen,
  activeEntries,
  onClose,
  onMarkItemsInCupboard,
  onRestoreItemToList,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraStatus, setCameraStatus] = useState<'starting' | 'ready' | 'unavailable'>('starting');
  const [cameraError, setCameraError] = useState('');
  const [capturedPreview, setCapturedPreview] = useState<string>('');
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [detectedItems, setDetectedItems] = useState<string[]>([]);
  const [matchedResults, setMatchedResults] = useState<
    Array<MatchedItemResult & { itemName: string; removed: boolean }>
  >([]);
  const [hasScanned, setHasScanned] = useState(false);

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
      setCameraError('Live camera preview is unavailable here. Use Take or Upload Photo below.');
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
        'Camera permission was declined or no camera was detected. You can still snap or upload a photo below.'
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
    setDetectedItems([]);
    setMatchedResults([]);
    setHasScanned(false);
    startCamera();

    return () => {
      stopCamera();
    };
  }, [isOpen, startCamera, stopCamera]);

  if (!isOpen) return null;

  const analyzeImage = async (dataUrl: string) => {
    setCapturedPreview(dataUrl);
    setScanning(true);
    setScanError('');
    setHasScanned(false);
    stopCamera();

    try {
      const payloadItems = activeEntries.map((e) => ({
        key: e.key,
        name: e.name,
        quantity: e.quantity,
        unit: e.unit,
      }));

      const res = await fetch('/api/cupboard-scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: dataUrl,
          neededItems: payloadItems,
        }),
      });

      const body = (await res.json()) as {
        detectedItems?: string[];
        matchedItems?: MatchedItemResult[];
        error?: string;
      };

      if (!res.ok) {
        throw new Error(body.error || 'Could not scan your cupboard photo.');
      }

      const detected = body.detectedItems ?? [];
      const matched = body.matchedItems ?? [];
      const entryByKey = new Map(activeEntries.map((e) => [e.key, e]));

      const enriched = matched
        .filter((m) => entryByKey.has(m.key))
        .map((m) => ({
          ...m,
          itemName: entryByKey.get(m.key)!.name,
          removed: true,
        }));

      setDetectedItems(detected);
      setMatchedResults(enriched);
      setHasScanned(true);

      if (enriched.length > 0) {
        onMarkItemsInCupboard(enriched.map((m) => m.key));
      }
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : 'Something went wrong while scanning your photo.'
      );
    } finally {
      setScanning(false);
    }
  };

  const handleCaptureFrame = () => {
    if (!videoRef.current || cameraStatus !== 'ready') return;
    const dataUrl = compressVideoFrame(videoRef.current);
    if (!dataUrl) return;
    analyzeImage(dataUrl);
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressFileToDataUrl(file);
      analyzeImage(dataUrl);
    } catch {
      setScanError('Could not read the selected photo.');
    } finally {
      e.target.value = '';
    }
  };

  const handleRescan = () => {
    setCapturedPreview('');
    setScanError('');
    setDetectedItems([]);
    setMatchedResults([]);
    setHasScanned(false);
    startCamera();
  };

  const handleToggleMatchedItem = (key: string) => {
    setMatchedResults((prev) =>
      prev.map((item) => {
        if (item.key !== key) return item;
        const nextRemoved = !item.removed;
        if (nextRemoved) {
          onMarkItemsInCupboard([key]);
        } else {
          onRestoreItemToList(key);
        }
        return { ...item, removed: nextRemoved };
      })
    );
  };

  const removedCount = matchedResults.filter((m) => m.removed).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cupboard-scanner-title"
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
            <h2 id="cupboard-scanner-title" className="font-display text-xl font-bold text-[#141915]">
              Scan Your Cupboard
            </h2>
            <p className="text-xs text-[#5E675F]">
              Show what you already have to remove it from your shopping list
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5E675F] hover:bg-[#F3F6F3] cursor-pointer"
            aria-label="Close cupboard scanner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Viewfinder or Captured Image Preview */}
          <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#141915] border border-[#DCE2DB] flex items-center justify-center">
            {capturedPreview ? (
              <img
                src={capturedPreview}
                alt="Captured cupboard photo"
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
                <p className="text-sm font-semibold">Checking what is in your cupboard...</p>
                <p className="text-xs text-white/75">
                  Comparing against {activeEntries.length} needed{' '}
                  {activeEntries.length === 1 ? 'item' : 'items'}
                </p>
              </div>
            )}
          </div>

          {scanError && (
            <div className="p-3.5 rounded-xl bg-[#FDF2F2] border border-[#F2C6C4] text-sm text-[#8C2F2B]">
              {scanError}
            </div>
          )}

          {/* Results Section */}
          {hasScanned && !scanning && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#F4F8F5] border border-[#CFE3D6]">
                {matchedResults.length > 0 ? (
                  <>
                    <p className="text-sm font-semibold text-[#1B5E3F]">
                      {removedCount} {removedCount === 1 ? 'item' : 'items'} automatically removed
                      from your shopping list
                    </p>
                    <p className="mt-0.5 text-xs text-[#434B44]">
                      Tap any item below if you still want to keep it on your list.
                    </p>

                    <div className="mt-3 divide-y divide-[#DCE8E0] bg-white rounded-xl border border-[#DCE8E0] overflow-hidden">
                      {matchedResults.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => handleToggleMatchedItem(item.key)}
                          className="w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAF8] cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                                item.removed
                                  ? 'bg-[#1B5E3F] border-[#1B5E3F] text-white'
                                  : 'bg-white border-[#B9C4B8] text-transparent'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                            </span>
                            <div className="min-w-0">
                              <p
                                className={`text-sm font-semibold truncate ${
                                  item.removed
                                    ? 'line-through text-[#5E675F]'
                                    : 'text-[#141915]'
                                }`}
                              >
                                {item.itemName}
                              </p>
                              <p className="text-xs text-[#6B756C] truncate">
                                Spotted as {item.detectedAs}
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-[#1B5E3F] shrink-0">
                            {item.removed ? 'Removed' : 'Keep'}
                          </span>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <div>
                    <p className="text-sm font-semibold text-[#141915]">
                      {activeEntries.length === 0
                        ? 'Your shopping list has no active items to match'
                        : 'No matching shopping list items spotted in this photo'}
                    </p>
                    <p className="mt-0.5 text-xs text-[#5E675F]">
                      Try scanning another shelf or opening containers closer to the camera.
                    </p>
                  </div>
                )}
              </div>

              {detectedItems.length > 0 && (
                <div className="text-xs text-[#5E675F] leading-relaxed">
                  <span className="font-semibold text-[#434B44]">Recognised in photo: </span>
                  {detectedItems.join(' · ')}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Bottom Action Controls */}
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
                  <span>Scan This Shelf</span>
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleRescan}
                disabled={scanning}
                className="flex-1 min-h-[48px] px-4 rounded-xl border border-[#D7DDD6] bg-white hover:bg-[#F3F6F3] text-sm font-semibold text-[#141915] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {cameraStatus === 'unavailable' ? (
                  <RotateCcw className="w-4 h-4" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                <span>Scan Another Shelf</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] px-6 rounded-xl bg-[#1B5E3F] text-white text-sm font-semibold hover:bg-[#164D33] transition-colors cursor-pointer"
              >
                Done
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

import React, {useState} from 'react';
import {Download, Share, Smartphone, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'primary' | 'secondary';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({variant = 'secondary'}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const baseClass =
    variant === 'primary'
      ? 'inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-medium rounded-lg bg-[#1B4D3E] text-[#FBF9F5] hover:bg-[#143D31] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : 'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium rounded-lg border border-[#D8D0C3] bg-white text-[#1C1917] hover:bg-[#F3EFE8] transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  if (isInstallable) {
    return (
      <button type="button" onClick={install} className={baseClass}>
        <Download className="w-4 h-4" />
        <span>Install Mobile App</span>
      </button>
    );
  }

  return (
    <>
      <button type="button" onClick={() => setShowGuide(true)} className={baseClass}>
        <Smartphone className="w-4 h-4" />
        <span>{isIOS ? 'Install on iPhone' : 'Mobile App Guide'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#FBF9F5] border border-[#E6E0D6] p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-widest text-[#78716C] font-medium">
                  Mobile Home Screen
                </p>
                <h3
                  id="install-guide-title"
                  className="text-2xl font-serif font-semibold text-[#1C1917] mt-1"
                >
                  Add SGPC Media to Your Phone
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close mobile guide"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#57534E] hover:bg-[#EFEAE0] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-sm text-[#44403C] leading-relaxed">
              {isIOS ? (
                <>
                  <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white border border-[#E6E0D6]">
                    <Share className="w-5 h-5 text-[#1B4D3E] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-[#1C1917]">1. Tap Share in Safari</p>
                      <p className="text-[#57534E] mt-0.5">
                        Open the Safari bottom toolbar and tap the Share icon.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white border border-[#E6E0D6]">
                    <Smartphone className="w-5 h-5 text-[#1B4D3E] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-[#1C1917]">2. Tap Add to Home Screen</p>
                      <p className="text-[#57534E] mt-0.5">
                        Once added, saved sermons open full-screen and play even without cell service.
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="p-3.5 rounded-xl bg-white border border-[#E6E0D6]">
                    <p className="font-semibold text-[#1C1917]">Android &amp; Mobile Chrome</p>
                    <p className="text-[#57534E] mt-1">
                      Open the browser menu and select <strong>Install app</strong> or{' '}
                      <strong>Add to Home screen</strong>.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-white border border-[#E6E0D6]">
                    <p className="font-semibold text-[#1C1917]">Direct File Downloads</p>
                    <p className="text-[#57534E] mt-1">
                      You can also tap <strong>Download</strong> on any sermon to save the audio or
                      video file straight into your phone’s Files or Music folder.
                    </p>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full min-h-[44px] rounded-lg bg-[#1B4D3E] text-[#FBF9F5] text-sm font-medium hover:bg-[#143D31] transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
};

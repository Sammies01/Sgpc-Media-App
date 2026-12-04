import React from 'react';
import {Calendar, Check, Clock, Copy, Sparkles, X} from 'lucide-react';
import type {ChurchServicesConfig} from '../types';

interface DaysOfServiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: ChurchServicesConfig | null;
}

export const DaysOfServiceModal: React.FC<DaysOfServiceModalProps> = ({
  isOpen,
  onClose,
  config,
}) => {
  const [copied, setCopied] = React.useState(false);

  if (!isOpen) return null;

  const headline = config?.headline || 'Days of Service';
  const services = config?.services || [];
  const notice =
    config?.notice ||
    'All are welcome to join us in person in the sanctuary or stream live with us online.';

  const handleCopySchedule = () => {
    const text = [
      'Saving Grace Pentecostal Church — Days of Service',
      '',
      ...services.map(
        (s) =>
          `• ${s.name}: ${s.day} at ${s.time}${s.description ? ` (${s.description})` : ''}`,
      ),
      '',
      notice,
      'Stream messages anytime on SGPC Media: ' + window.location.origin,
    ].join('\n');

    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="days-of-service-title"
    >
      <div className="w-full sm:max-w-xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#FBF9F5] border border-[#E6E0D6] shadow-2xl flex flex-col">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-[#FBF9F5]/95 backdrop-blur-md border-b border-[#E6E0D6]">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/church_logo_copy_2e301ace.png"
              alt="Saving Grace Pentecostal Church"
              className="w-9 h-9 rounded-full object-cover border border-[#D8D0C3] shadow-xs"
            />
            <div>
              <p className="text-[11px] uppercase tracking-widest text-[#78716C] font-medium">
                Saving Grace Pentecostal Church
              </p>
              <h2
                id="days-of-service-title"
                className="text-lg font-serif font-semibold text-[#1C1917]"
              >
                {headline}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Days of Service schedule"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#57534E] hover:bg-[#EFEAE0] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          <div className="rounded-xl bg-white border border-[#E6E0D6] p-4 text-sm text-[#44403C] leading-relaxed">
            <div className="flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-[#1B4D3E] shrink-0 mt-0.5" />
              <p>{notice}</p>
            </div>
          </div>

          <div className="space-y-3.5">
            <h3 className="text-xs uppercase tracking-widest text-[#78716C] font-semibold">
              Weekly Service Schedule
            </h3>

            {services.length === 0 ? (
              <p className="text-sm text-[#57534E] italic py-2">
                Service schedule currently being updated by the media team.
              </p>
            ) : (
              <div className="space-y-3">
                {services.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[#E6E0D6] bg-white p-4 transition-all hover:border-[#C7BEB0]"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                            item.isMidweek
                              ? 'bg-[#EFEAE0] text-[#1B4D3E]'
                              : 'bg-[#1B4D3E] text-[#FBF9F5]'
                          }`}
                        >
                          {item.isMidweek ? 'Midweek Service' : 'Sunday Worship'}
                        </span>
                        <h4 className="text-base font-serif font-semibold text-[#1C1917]">
                          {item.name}
                        </h4>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs font-mono font-medium text-[#1B4D3E] bg-[#1B4D3E]/10 px-2.5 py-1 rounded-md self-start sm:self-auto">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{item.day}: {item.time}</span>
                      </div>
                    </div>

                    {item.description && (
                      <p className="mt-2 text-xs text-[#57534E] leading-relaxed">
                        {item.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Action button */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[#E6E0D6]">
            <button
              type="button"
              onClick={handleCopySchedule}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-lg border border-[#D8D0C3] bg-white text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE8] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-[#14532D]" />
                  <span>Schedule Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-[#57534E]" />
                  <span>Copy Weekly Schedule</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2 rounded-lg bg-[#1B4D3E] text-[#FBF9F5] text-xs font-medium hover:bg-[#143D31] transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

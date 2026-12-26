import React, { useEffect, useState } from 'react';
import { Save, Trash2, Video } from 'lucide-react';
import { api } from '../../lib/api';
import { parseSafeVideoEmbed } from '../../lib/advancedUtils';
import type { FacultyMember } from '../../lib/types';
import { LazyVideoEmbed } from '../ui/LazyVideoEmbed';

interface FacultyVideosManagerProps {
  token: string;
  faculty: FacultyMember[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

type VideoDraft = {
  videoUrl: string;
  videoDescription: string;
  videoPublished: boolean;
};

function buildInitialDrafts(faculty: FacultyMember[]): Record<string, VideoDraft> {
  return Object.fromEntries(
    faculty.map((f) => [
      f.id,
      {
        videoUrl: f.videoUrl || '',
        videoDescription: f.videoDescription || '',
        videoPublished: Boolean(f.videoPublished),
      },
    ]),
  );
}

export const FacultyVideosManager: React.FC<FacultyVideosManagerProps> = ({
  token,
  faculty,
  onRefresh,
  onToast,
}) => {
  const [drafts, setDrafts] = useState<Record<string, VideoDraft>>(() =>
    buildInitialDrafts(faculty),
  );
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    setDrafts(buildInitialDrafts(faculty));
  }, [faculty]);

  const getDraft = (f: FacultyMember): VideoDraft =>
    drafts[f.id] || {
      videoUrl: f.videoUrl || '',
      videoDescription: f.videoDescription || '',
      videoPublished: Boolean(f.videoPublished),
    };

  const setDraft = (id: string, next: VideoDraft) => {
    setDrafts((prev) => ({ ...prev, [id]: next }));
  };

  const handleSave = async (member: FacultyMember) => {
    const d = getDraft(member);
    const trimmedUrl = d.videoUrl.trim();
    if (trimmedUrl && !parseSafeVideoEmbed(trimmedUrl)) {
      onToast('Enter a valid YouTube (watch, youtu.be, shorts, live) or Vimeo video URL.', 'error');
      return;
    }

    const normalizedUrl = trimmedUrl
      ? /^https?:\/\//i.test(trimmedUrl)
        ? trimmedUrl
        : `https://${trimmedUrl}`
      : null;

    setSavingId(member.id);
    try {
      await api.updateFacultyVideo(token, member.id, {
        videoUrl: normalizedUrl,
        videoDescription: d.videoDescription.trim(),
        videoPublished: normalizedUrl ? d.videoPublished : false,
      });
      await onRefresh();
      onToast(`Saved video settings for ${member.displayName}.`);
    } catch (err) {
      onToast((err as Error).message || 'Invalid video URL or save failed.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const handleClear = async (member: FacultyMember) => {
    setSavingId(member.id);
    try {
      await api.updateFacultyVideo(token, member.id, {
        videoUrl: null,
        videoDescription: '',
        videoPublished: false,
      });
      setDraft(member.id, { videoUrl: '', videoDescription: '', videoPublished: false });
      await onRefresh();
      onToast(`Removed video for ${member.displayName}.`);
    } catch (err) {
      onToast((err as Error).message || 'Failed to remove video.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const activeFaculty = faculty.filter((f) => !f.isArchived);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-['Plus_Jakarta_Sans'] text-xl font-bold text-[#171321]">
          Faculty Introduction Videos
        </h2>
        <p className="text-sm text-[#4F4A5C]">
          Attach verified YouTube (watch, Shorts, Live, youtu.be) or Vimeo introduction videos directly to faculty profiles. Published videos appear immediately on the public Faculty page.
        </p>
      </div>

      {activeFaculty.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-[#6B6675]">
          No active faculty profiles found. Add faculty in the Faculty tab first.
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {activeFaculty.map((member) => {
            const d = getDraft(member);
            const trimmedUrl = d.videoUrl.trim();
            const parsedEmbed = trimmedUrl ? parseSafeVideoEmbed(trimmedUrl) : null;
            const hasInvalidUrl = Boolean(trimmedUrl && !parsedEmbed);
            const isSaving = savingId === member.id;

            return (
              <div key={member.id} className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F5F1FF] text-[#5420B8]">
                      <Video className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-['Plus_Jakarta_Sans'] text-base font-bold text-[#171321]">
                        {member.displayName}
                      </h3>
                      <p className="text-xs text-[#6B6675]">
                        {member.subject}
                        {!member.isPublished && ' · Profile hidden on site'}
                      </p>
                    </div>
                  </div>
                  {(member.videoUrl || trimmedUrl) && (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void handleClear(member)}
                      title="Remove video"
                      className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>

                <div className="mt-4 space-y-3">
                  <div>
                    <label
                      htmlFor={`fac-video-url-${member.id}`}
                      className="block text-xs font-semibold text-[#171321]"
                    >
                      YouTube or Vimeo URL
                    </label>
                    <input
                      id={`fac-video-url-${member.id}`}
                      type="text"
                      value={d.videoUrl}
                      onChange={(e) => {
                        const val = e.target.value;
                        const wasEmpty = !d.videoUrl.trim();
                        const shouldAutoPublish = wasEmpty && Boolean(parseSafeVideoEmbed(val));
                        setDraft(member.id, {
                          ...d,
                          videoUrl: val,
                          videoPublished: shouldAutoPublish ? true : d.videoPublished,
                        });
                      }}
                      placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                      className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm focus:outline-none ${
                        hasInvalidUrl
                          ? 'border-red-400 focus:border-red-500'
                          : 'border-gray-300 focus:border-[#5420B8]'
                      }`}
                    />
                    {hasInvalidUrl && (
                      <p className="mt-1 text-xs text-red-600">
                        Enter a valid YouTube (watch, youtu.be, shorts, live) or Vimeo video URL.
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`fac-video-desc-${member.id}`}
                      className="block text-xs font-semibold text-[#171321]"
                    >
                      Short Video Description
                    </label>
                    <input
                      id={`fac-video-desc-${member.id}`}
                      type="text"
                      value={d.videoDescription}
                      onChange={(e) => setDraft(member.id, { ...d, videoDescription: e.target.value })}
                      placeholder="e.g. How we build Physics intuition for JEE Advanced"
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none"
                    />
                  </div>

                  {parsedEmbed && (
                    <LazyVideoEmbed
                      videoUrl={d.videoUrl}
                      thumbnailUrl={member.videoThumbnailUrl || member.photoUrl}
                      title={`${member.displayName} Intro`}
                    />
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <label className="flex items-center gap-2 text-xs font-medium text-[#171321]">
                      <input
                        type="checkbox"
                        checked={d.videoPublished}
                        onChange={(e) => setDraft(member.id, { ...d, videoPublished: e.target.checked })}
                      />
                      Published on public Faculty page
                    </label>
                    <button
                      type="button"
                      disabled={isSaving || hasInvalidUrl}
                      onClick={() => void handleSave(member)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#5420B8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#431896] disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {isSaving ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Save, Trash2, Video } from 'lucide-react';
import { api } from '../../lib/api';
import { parseSafeVideoEmbed } from '../../lib/advancedUtils';
import type { FacultyMember } from '../../lib/types';
import { LazyVideoEmbed } from '../ui/LazyVideoEmbed';
import { Button, Card, EmptyState } from '../ui/DawnUI';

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
        <h2 className="font-display text-xl font-bold text-[var(--text)]">
          Faculty Introduction Videos
        </h2>
        <p className="text-sm text-[var(--text-muted)]">
          Attach verified YouTube (watch, Shorts, Live, youtu.be) or Vimeo introduction videos directly to faculty profiles. Published videos appear immediately on the public Faculty page.
        </p>
      </div>

      {activeFaculty.length === 0 ? (
        <EmptyState
          title="No active faculty profiles"
          description="No active faculty profiles found. Add faculty in the Faculty tab first."
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {activeFaculty.map((member) => {
            const d = getDraft(member);
            const trimmedUrl = d.videoUrl.trim();
            const parsedEmbed = trimmedUrl ? parseSafeVideoEmbed(trimmedUrl) : null;
            const hasInvalidUrl = Boolean(trimmedUrl && !parsedEmbed);
            const isSaving = savingId === member.id;

            return (
              <Card key={member.id} className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--sun-500)]/15 text-[var(--accent-text)]">
                      <Video className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-bold text-[var(--text)]">
                        {member.displayName}
                      </h3>
                      <p className="text-xs text-[var(--text-muted)]">
                        {member.subject}
                        {!member.isPublished && ' · Profile hidden on site'}
                      </p>
                    </div>
                  </div>
                  {(member.videoUrl || trimmedUrl) && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isSaving}
                      onClick={() => void handleClear(member)}
                      title="Remove video"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-[var(--danger)]" />
                      <span>Clear</span>
                    </Button>
                  )}
                </div>

                <div className="mt-4 space-y-3">
                  <div>
                    <label
                      htmlFor={`fac-video-url-${member.id}`}
                      className="block text-xs font-semibold text-[var(--text)]"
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
                      className={`mt-1 w-full rounded-lg border bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] focus:outline-none ${
                        hasInvalidUrl
                          ? 'border-[var(--danger)]'
                          : 'border-[var(--border)] focus:border-[var(--sun-500)]'
                      }`}
                    />
                    {hasInvalidUrl && (
                      <p className="mt-1 text-xs text-[var(--danger)]">
                        Enter a valid YouTube (watch, youtu.be, shorts, live) or Vimeo video URL.
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`fac-video-desc-${member.id}`}
                      className="block text-xs font-semibold text-[var(--text)]"
                    >
                      Short Video Description
                    </label>
                    <input
                      id={`fac-video-desc-${member.id}`}
                      type="text"
                      value={d.videoDescription}
                      onChange={(e) => setDraft(member.id, { ...d, videoDescription: e.target.value })}
                      placeholder="e.g. How we build Physics intuition for JEE Advanced"
                      className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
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
                    <label className="flex items-center gap-2 text-xs font-medium text-[var(--text)] cursor-pointer">
                      <input
                        type="checkbox"
                        className="accent-[var(--sun-500)]"
                        checked={d.videoPublished}
                        onChange={(e) => setDraft(member.id, { ...d, videoPublished: e.target.checked })}
                      />
                      Published on public Faculty page
                    </label>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={isSaving || hasInvalidUrl}
                      onClick={() => void handleSave(member)}
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{isSaving ? 'Saving…' : 'Save'}</span>
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

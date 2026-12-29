import React, { useState } from 'react';
import { Archive, CheckCircle2, Edit3, Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import type { ExamCategory, StoryVerificationStatus, SuccessStory } from '../../lib/advancedTypes';
import { STORY_STATUS_LABELS } from '../../lib/advancedUtils';
import { MediaUploader } from './MediaUploader';
import { LazyVideoEmbed } from '../ui/LazyVideoEmbed';
import { Badge, Button, Card, EmptyState } from '../ui/DawnUI';

interface SuccessStoriesManagerProps {
  token: string;
  stories: SuccessStory[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

const EMPTY_FORM = {
  studentName: '',
  examType: 'JEE' as ExamCategory,
  academicYear: new Date().getFullYear(),
  rankText: '',
  percentile: '',
  instituteSelection: '',
  achievementTitle: '',
  description: '',
  imageUrl: null as string | null,
  imageThumbUrl: null as string | null,
  imageBlurUrl: null as string | null,
  videoUrl: '',
  verificationStatus: 'draft' as StoryVerificationStatus,
  verificationEvidence: '',
  consentName: false,
  consentPhoto: false,
  consentRank: false,
  consentVideo: false,
  isFeatured: false,
  isArchived: false,
  published: false,
  displayOrder: 0,
};

const INPUT_CLASS =
  'mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none';

export const SuccessStoriesManager: React.FC<SuccessStoriesManagerProps> = ({
  token,
  stories,
  onRefresh,
  onToast,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEdit = (story: SuccessStory) => {
    setEditingId(story.id);
    setForm({
      studentName: story.studentName,
      examType: story.examType,
      academicYear: story.academicYear,
      rankText: story.rankText,
      percentile: story.percentile,
      instituteSelection: story.instituteSelection,
      achievementTitle: story.achievementTitle,
      description: story.description,
      imageUrl: story.imageUrl,
      imageThumbUrl: story.imageThumbUrl || null,
      imageBlurUrl: story.imageBlurUrl || null,
      videoUrl: story.videoUrl || '',
      verificationStatus: story.verificationStatus,
      verificationEvidence: story.verificationEvidence || '',
      consentName: story.consentName,
      consentPhoto: story.consentPhoto,
      consentRank: story.consentRank,
      consentVideo: story.consentVideo,
      isFeatured: story.isFeatured,
      isArchived: story.isArchived,
      published: story.published,
      displayOrder: story.displayOrder,
    });
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        videoUrl: form.videoUrl.trim() || null,
      };
      if (editingId) {
        await api.updateSuccessStory(token, editingId, payload);
        onToast('Success story updated.');
      } else {
        await api.createSuccessStory(token, payload);
        onToast('Success story added.');
      }
      setShowForm(false);
      await onRefresh();
    } catch (err) {
      onToast((err as Error).message || 'Unable to save success story.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--text)]">
            Student Success Stories
          </h2>
          <p className="text-sm text-[var(--text-muted)]">
            Draft → Pending Verification → Verified → Published. Public pages only display verified stories with explicit consent.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={openNew}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Story</span>
        </Button>
      </div>

      {showForm && (
        <Card className="p-6">
          <form onSubmit={handleSave} className="space-y-5">
            <h3 className="font-display text-base font-bold text-[var(--text)]">
              {editingId ? 'Edit Success Story' : 'Add Verified Student Success Story'}
            </h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--text)]">Student Name *</label>
                <input
                  required
                  value={form.studentName}
                  onChange={(e) => setForm({ ...form, studentName: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--text)]">Exam</label>
                <select
                  value={form.examType}
                  onChange={(e) => setForm({ ...form, examType: e.target.value as ExamCategory })}
                  className={INPUT_CLASS}
                >
                  <option value="JEE">JEE</option>
                  <option value="NEET">NEET</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--text)]">Academic Year *</label>
                <input
                  type="number"
                  required
                  value={form.academicYear}
                  onChange={(e) => setForm({ ...form, academicYear: Number(e.target.value) })}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--text)]">Rank / Score</label>
                <input
                  value={form.rankText}
                  onChange={(e) => setForm({ ...form, rankText: e.target.value })}
                  placeholder="e.g. AIR 1240 or 650/720"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--text)]">Percentile</label>
                <input
                  value={form.percentile}
                  onChange={(e) => setForm({ ...form, percentile: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--text)]">College / Selection</label>
                <input
                  value={form.instituteSelection}
                  onChange={(e) => setForm({ ...form, instituteSelection: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[var(--text)]">Achievement Title *</label>
                <input
                  required
                  value={form.achievementTitle}
                  onChange={(e) => setForm({ ...form, achievementTitle: e.target.value })}
                  placeholder="Short headline for the card"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--text)]">YouTube / Vimeo Testimonial URL</label>
                <input
                  value={form.videoUrl}
                  onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            {form.videoUrl.trim() && (
              <div className="max-w-md">
                <LazyVideoEmbed videoUrl={form.videoUrl} title="Preview" />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[var(--text)]">Story Description</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text)]">Student Photograph</label>
              <MediaUploader
                token={token}
                folder="results"
                label="Student Photograph (Optional)"
                fallbackLabel={form.studentName.slice(0, 2).toUpperCase() || 'ST'}
                value={{
                  photoUrl: form.imageUrl,
                  photoDetailUrl: form.imageUrl,
                  photoThumbUrl: form.imageThumbUrl,
                  photoBlurUrl: form.imageBlurUrl,
                }}
                onChange={(asset) =>
                  setForm({
                    ...form,
                    imageUrl: asset?.photoUrl || null,
                    imageThumbUrl: asset?.photoThumbUrl || null,
                    imageBlurUrl: asset?.photoBlurUrl || null,
                  })
                }
              />
            </div>

            <div className="grid gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[var(--text)]">Verification Status</label>
                <select
                  value={form.verificationStatus}
                  onChange={(e) => {
                    const st = e.target.value as StoryVerificationStatus;
                    setForm({ ...form, verificationStatus: st, published: st === 'published' });
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="draft">Draft</option>
                  <option value="pending_verification">Pending Verification</option>
                  <option value="verified">Verified</option>
                  <option value="published">Published (requires consent)</option>
                </select>
                <input
                  placeholder="Internal verification note (never shown publicly)"
                  value={form.verificationEvidence}
                  onChange={(e) => setForm({ ...form, verificationEvidence: e.target.value })}
                  className="mt-2 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)]"
                />
              </div>

              <div className="space-y-2 text-xs font-medium text-[var(--text)]">
                <p className="font-semibold text-[var(--accent-text)]">Explicit Student / Parent Consent</p>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" className="accent-[var(--sun-500)]" checked={form.consentName} onChange={(e) => setForm({ ...form, consentName: e.target.checked })} />
                  Consent to publish name (required to publish)
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" className="accent-[var(--sun-500)]" checked={form.consentPhoto} onChange={(e) => setForm({ ...form, consentPhoto: e.target.checked })} />
                  Consent to display photograph
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" className="accent-[var(--sun-500)]" checked={form.consentRank} onChange={(e) => setForm({ ...form, consentRank: e.target.checked })} />
                  Consent to display rank / percentile
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" className="accent-[var(--sun-500)]" checked={form.consentVideo} onChange={(e) => setForm({ ...form, consentVideo: e.target.checked })} />
                  Consent to embed video testimonial
                </label>
                <label className="flex items-center gap-2 pt-1 cursor-pointer">
                  <input type="checkbox" className="accent-[var(--sun-500)]" checked={form.isFeatured} onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })} />
                  Highlight as featured story
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={saving}>
                {saving ? 'Saving…' : 'Save Story'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {stories.length === 0 ? (
          <div className="col-span-full">
            <EmptyState
              title="No success stories yet"
              description='Click "Add Story" to submit a verified student achievement.'
            />
          </div>
        ) : (
          stories.map((story) => (
            <Card key={story.id} className="flex flex-col p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[var(--accent-text)]">
                    {story.examType} · {story.academicYear} · {STORY_STATUS_LABELS[story.verificationStatus] || story.verificationStatus}
                  </p>
                  <h4 className="mt-1 font-display text-base font-bold text-[var(--text)]">
                    {story.studentName}
                  </h4>
                  <p className="text-xs text-[var(--text-muted)]">{story.achievementTitle}</p>
                </div>
                {story.published && (
                  <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />}>
                    Published
                  </Badge>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-[var(--text-muted)]">
                <span>Name: {story.consentName ? 'Yes' : 'No'}</span>
                <span>Photo: {story.consentPhoto ? 'Yes' : 'No'}</span>
                <span>Rank: {story.consentRank ? 'Yes' : 'No'}</span>
                <span>Video: {story.consentVideo ? 'Yes' : 'No'}</span>
              </div>
              <div className="mt-4 flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
                <Button variant="outline" size="sm" onClick={() => openEdit(story)}>
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    try {
                      await api.updateSuccessStory(token, story.id, { isArchived: !story.isArchived, published: false });
                      await onRefresh();
                      onToast(story.isArchived ? 'Story restored to draft.' : 'Story archived.');
                    } catch (err) {
                      onToast((err as Error).message || 'Could not update story status.', 'error');
                    }
                  }}
                >
                  <Archive className="h-3.5 w-3.5 text-[var(--warning)]" aria-hidden="true" />
                  <span>{story.isArchived ? 'Restore' : 'Archive'}</span>
                </Button>
                <button
                  type="button"
                  aria-label={`Delete ${story.studentName}`}
                  onClick={async () => {
                    try {
                      await api.deleteSuccessStory(token, story.id);
                      await onRefresh();
                      onToast('Story deleted.');
                    } catch (err) {
                      onToast((err as Error).message || 'Could not delete story.', 'error');
                    }
                  }}
                  className="rounded-md p-1.5 text-[var(--danger)] hover:bg-[var(--danger)]/10 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
};

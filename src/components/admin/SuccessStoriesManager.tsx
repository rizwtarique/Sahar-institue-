import React, { useState } from 'react';
import { Archive, CheckCircle2, Edit3, Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import type { ExamCategory, StoryVerificationStatus, SuccessStory } from '../../lib/advancedTypes';
import { STORY_STATUS_LABELS } from '../../lib/advancedUtils';
import { MediaUploader } from './MediaUploader';
import { LazyVideoEmbed } from '../ui/LazyVideoEmbed';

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
          <h2 className="font-['Plus_Jakarta_Sans'] text-xl font-bold text-[#171321]">
            Student Success Stories
          </h2>
          <p className="text-sm text-[#4F4A5C]">
            Draft → Pending Verification → Verified → Published. Public pages only display verified stories with explicit consent.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#5420B8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#431896]"
        >
          <Plus className="h-4 w-4" />
          Add Story
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="space-y-5 rounded-2xl border border-purple-200 bg-white p-6 shadow-xs">
          <h3 className="font-['Plus_Jakarta_Sans'] text-base font-bold text-[#171321]">
            {editingId ? 'Edit Success Story' : 'Add Verified Student Success Story'}
          </h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-[#171321]">Student Name *</label>
              <input
                required
                value={form.studentName}
                onChange={(e) => setForm({ ...form, studentName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#171321]">Exam</label>
              <select
                value={form.examType}
                onChange={(e) => setForm({ ...form, examType: e.target.value as ExamCategory })}
                className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
              >
                <option value="JEE">JEE</option>
                <option value="NEET">NEET</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#171321]">Academic Year *</label>
              <input
                type="number"
                required
                value={form.academicYear}
                onChange={(e) => setForm({ ...form, academicYear: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#171321]">Rank / Score</label>
              <input
                value={form.rankText}
                onChange={(e) => setForm({ ...form, rankText: e.target.value })}
                placeholder="e.g. AIR 1240 or 650/720"
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#171321]">Percentile</label>
              <input
                value={form.percentile}
                onChange={(e) => setForm({ ...form, percentile: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#171321]">College / Selection</label>
              <input
                value={form.instituteSelection}
                onChange={(e) => setForm({ ...form, instituteSelection: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#171321]">Achievement Title *</label>
              <input
                required
                value={form.achievementTitle}
                onChange={(e) => setForm({ ...form, achievementTitle: e.target.value })}
                placeholder="Short headline for the card"
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#171321]">YouTube / Vimeo Testimonial URL</label>
              <input
                value={form.videoUrl}
                onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                placeholder="https://www.youtube.com/watch?v=..."
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {form.videoUrl.trim() && (
            <div className="max-w-md">
              <LazyVideoEmbed videoUrl={form.videoUrl} title="Preview" />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#171321]">Story Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#171321]">Student Photograph</label>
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

          <div className="grid gap-4 rounded-xl border border-purple-100 bg-[#F7F3FF]/60 p-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#171321]">Verification Status</label>
              <select
                value={form.verificationStatus}
                onChange={(e) => {
                  const st = e.target.value as StoryVerificationStatus;
                  setForm({ ...form, verificationStatus: st, published: st === 'published' });
                }}
                className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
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
                className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs"
              />
            </div>

            <div className="space-y-2 text-xs font-medium text-[#171321]">
              <p className="font-semibold text-[#5420B8]">Explicit Student / Parent Consent</p>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={form.consentName} onChange={(e) => setForm({ ...form, consentName: e.target.checked })} />
                Consent to publish name (required to publish)
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={form.consentPhoto} onChange={(e) => setForm({ ...form, consentPhoto: e.target.checked })} />
                Consent to display photograph
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={form.consentRank} onChange={(e) => setForm({ ...form, consentRank: e.target.checked })} />
                Consent to display rank / percentile
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={form.consentVideo} onChange={(e) => setForm({ ...form, consentVideo: e.target.checked })} />
                Consent to embed video testimonial
              </label>
              <label className="flex items-center gap-2 pt-1">
                <input type="checkbox" checked={form.isFeatured} onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })} />
                Highlight as featured story
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#5420B8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#431896] disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save Story'}
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {stories.length === 0 ? (
          <div className="col-span-full rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
            No success stories created yet. Click &ldquo;Add Story&rdquo; to submit a verified student achievement.
          </div>
        ) : (
          stories.map((story) => (
            <div key={story.id} className="flex flex-col rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#5420B8]">
                    {story.examType} · {story.academicYear} · {STORY_STATUS_LABELS[story.verificationStatus] || story.verificationStatus}
                  </p>
                  <h4 className="mt-1 font-['Plus_Jakarta_Sans'] text-base font-bold text-[#171321]">
                    {story.studentName}
                  </h4>
                  <p className="text-xs text-[#4F4A5C]">{story.achievementTitle}</p>
                </div>
                {story.published && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />}
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-[#4F4A5C]">
                <span>Name: {story.consentName ? 'Yes' : 'No'}</span>
                <span>Photo: {story.consentPhoto ? 'Yes' : 'No'}</span>
                <span>Rank: {story.consentRank ? 'Yes' : 'No'}</span>
                <span>Video: {story.consentVideo ? 'Yes' : 'No'}</span>
              </div>
              <div className="mt-4 flex items-center justify-end gap-2 border-t border-gray-100 pt-3">
                <button
                  type="button"
                  onClick={() => openEdit(story)}
                  className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-2.5 py-1 text-xs font-semibold text-[#171321] hover:bg-gray-50"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await api.updateSuccessStory(token, story.id, { isArchived: !story.isArchived, published: false });
                      await onRefresh();
                      onToast(story.isArchived ? 'Story restored to draft.' : 'Story archived.');
                    } catch (err) {
                      onToast((err as Error).message || 'Could not update story status.', 'error');
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-2.5 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-50"
                >
                  <Archive className="h-3.5 w-3.5" /> {story.isArchived ? 'Restore' : 'Archive'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await api.deleteSuccessStory(token, story.id);
                      await onRefresh();
                      onToast('Story deleted.');
                    } catch (err) {
                      onToast((err as Error).message || 'Could not delete story.', 'error');
                    }
                  }}
                  className="rounded-md p-1.5 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

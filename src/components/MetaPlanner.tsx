import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  Download,
  Edit3,
  Plus,
  RefreshCw,
  Save,
  Share2,
  Sparkles,
  Trash2,
  X,
  AlertCircle,
  Clock,
  Tag,
  StickyNote,
} from 'lucide-react';

interface CallGeminiOptions {
  prompt: string;
  systemInstruction?: string;
  imageDataUrl?: string | null;
}

export type PlannerStatus = 'draft' | 'ready' | 'published';
export type PlannerPlatform = 'both' | 'instagram' | 'facebook';

export interface PlannerPost {
  id: string;
  day: string;
  time: string;
  type: string;
  platform: PlannerPlatform;
  status: PlannerStatus;
  text: string;
  hashtags: string;
  note?: string;
}

interface MetaPlannerProps {
  userId: string;
  callGeminiText: (opts: CallGeminiOptions) => Promise<string>;
  handleCopy: (text: string, id: string) => void;
  copiedId: string | null;
  showToast: (msg: string) => void;
}

const DEFAULT_POSTS: PlannerPost[] = [
  {
    id: 'default-1',
    day: 'Vendredi',
    time: '12:00',
    type: 'Gastronomie',
    platform: 'both',
    status: 'ready',
    text: "Weekend gourmand à Scherwiller ! 🍷 Venez découvrir notre suggestion du Chef accompagnée d'un cru d'Alsace d'exception.",
    hashtags: '#AubergeRamstein #GastronomieAlsace #Scherwiller',
    note: "Associer une photo d'assiette du Chef.",
  },
  {
    id: 'default-2',
    day: 'Dimanche',
    time: '18:30',
    type: 'Séjour & Spa',
    platform: 'both',
    status: 'draft',
    text: 'Prolongez le week-end au calme... Une nuit au cœur du vignoble suivie d’un petit-déjeuner alsacien. 🛌✨',
    hashtags: '#HotelAlsace #WeekendVignoble #AubergeRamstein',
    note: '',
  },
];

const CATEGORY_SUGGESTIONS = [
  'Gastronomie',
  'Menu du Marché',
  'Séjour & Spa',
  'Événement',
  'Offre spéciale',
  'Coulisses',
];

const STATUS_META: Record<
  PlannerStatus,
  { label: string; badgeClass: string }
> = {
  draft: {
    label: 'Brouillon',
    badgeClass: 'bg-stone-800/80 text-stone-300 border-stone-700',
  },
  ready: {
    label: 'Prêt à publier',
    badgeClass: 'bg-amber-950/60 text-amber-300 border-amber-700/60',
  },
  published: {
    label: 'Publié',
    badgeClass: 'bg-emerald-950/60 text-emerald-300 border-emerald-700/60',
  },
};

const PLATFORM_LABELS: Record<PlannerPlatform, string> = {
  both: 'Instagram & Facebook',
  instagram: 'Instagram',
  facebook: 'Facebook',
};

function createEmptyPost(): PlannerPost {
  return {
    id: `post-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    day: 'Mercredi',
    time: '11:30',
    type: 'Gastronomie',
    platform: 'both',
    status: 'draft',
    text: '',
    hashtags: '#AubergeRamstein #Scherwiller #GastronomieAlsace',
    note: '',
  };
}

function csvEscape(value: string): string {
  const safe = value.replace(/\r?\n/g, ' ');
  return `"${safe.replace(/"/g, '""')}"`;
}

export function MetaPlanner({
  userId,
  callGeminiText,
  handleCopy,
  copiedId,
  showToast,
}: MetaPlannerProps) {
  const storageKey = `ramstein_meta_planner_${userId}`;

  const [posts, setPosts] = useState<PlannerPost[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed as PlannerPost[];
        }
      }
    } catch {
      // Fallback to default posts
    }
    return DEFAULT_POSTS;
  });

  const [statusFilter, setStatusFilter] = useState<'all' | PlannerStatus>(
    'all'
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftPost, setDraftPost] = useState<PlannerPost | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [isAiAssisting, setIsAiAssisting] = useState(false);
  const [editorError, setEditorError] = useState('');

  const persistPosts = (nextPosts: PlannerPost[]) => {
    setPosts(nextPosts);
    try {
      localStorage.setItem(storageKey, JSON.stringify(nextPosts));
    } catch {
      // Ignore storage quota errors
    }
  };

  const filteredPosts = useMemo(() => {
    if (statusFilter === 'all') return posts;
    return posts.filter((p) => p.status === statusFilter);
  }, [posts, statusFilter]);

  const counts = useMemo(() => {
    return {
      all: posts.length,
      draft: posts.filter((p) => p.status === 'draft').length,
      ready: posts.filter((p) => p.status === 'ready').length,
      published: posts.filter((p) => p.status === 'published').length,
    };
  }, [posts]);

  const startCreate = () => {
    const empty = createEmptyPost();
    setDraftPost(empty);
    setEditingId(empty.id);
    setIsCreatingNew(true);
    setEditorError('');
  };

  const startEdit = (post: PlannerPost) => {
    setDraftPost({ ...post });
    setEditingId(post.id);
    setIsCreatingNew(false);
    setEditorError('');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraftPost(null);
    setIsCreatingNew(false);
    setEditorError('');
  };

  const saveDraft = () => {
    if (!draftPost) return;
    if (!draftPost.text.trim()) {
      setEditorError('Veuillez saisir le texte de la publication avant d’enregistrer.');
      return;
    }

    const normalized: PlannerPost = {
      ...draftPost,
      day: draftPost.day.trim() || 'À définir',
      time: draftPost.time.trim() || '12:00',
      type: draftPost.type.trim() || 'Gastronomie',
      text: draftPost.text.trim(),
      hashtags: draftPost.hashtags.trim(),
      note: draftPost.note?.trim() || '',
    };

    const nextPosts = isCreatingNew
      ? [normalized, ...posts]
      : posts.map((p) => (p.id === normalized.id ? normalized : p));

    persistPosts(nextPosts);
    cancelEdit();
    showToast(
      isCreatingNew
        ? 'Nouvelle publication ajoutée au planning !'
        : 'Publication mise à jour !'
    );
  };

  const duplicatePost = (post: PlannerPost) => {
    const copy: PlannerPost = {
      ...post,
      id: `post-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status: 'draft',
      day: `${post.day} (copie)`,
    };
    const index = posts.findIndex((p) => p.id === post.id);
    const nextPosts = [...posts];
    nextPosts.splice(index + 1, 0, copy);
    persistPosts(nextPosts);
    showToast('Publication dupliquée en brouillon.');
  };

  const deletePost = (id: string) => {
    const nextPosts = posts.filter((p) => p.id !== id);
    persistPosts(nextPosts);
    if (editingId === id) {
      cancelEdit();
    }
    showToast('Publication supprimée.');
  };

  const cycleStatus = (post: PlannerPost) => {
    const order: PlannerStatus[] = ['draft', 'ready', 'published'];
    const nextStatus = order[(order.indexOf(post.status) + 1) % order.length];
    const nextPosts = posts.map((p) =>
      p.id === post.id ? { ...p, status: nextStatus } : p
    );
    persistPosts(nextPosts);
  };

  const handleExportCsv = () => {
    const headers = [
      'Jour / Date',
      'Heure',
      'Catégorie',
      'Plateforme',
      'Statut',
      'Texte',
      'Hashtags',
      'Note interne',
    ];
    const rows = posts.map((p) =>
      [
        p.day,
        p.time,
        p.type,
        PLATFORM_LABELS[p.platform],
        STATUS_META[p.status].label,
        p.text,
        p.hashtags,
        p.note || '',
      ]
        .map(csvEscape)
        .join(',')
    );
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'planning-meta-auberge-ramstein.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Planning exporté en CSV !');
  };

  const handleAiPolishDraft = async () => {
    if (!draftPost) return;
    setIsAiAssisting(true);
    setEditorError('');
    const systemInstruction = `Tu es l'assistant marketing de l'Auberge Ramstein à Scherwiller (Alsace, Route des Vins).
Rédige ou améliore un post Instagram/Facebook court, chaleureux et gourmand avec des emojis adaptés et une incitation douce à réserver (03.88.82.17.00 ou lien en bio).
Retourne uniquement le texte de la publication (sans guillemets, sans préambule, sans hashtags car ils sont gérés dans un champ séparé).`;

    const prompt = draftPost.text.trim()
      ? `Améliore et rends plus engageant ce brouillon de publication :\n"${draftPost.text}"\nCatégorie : ${draftPost.type}\nCréneau : ${draftPost.day} à ${draftPost.time}\nPlateforme : ${PLATFORM_LABELS[draftPost.platform]}`
      : `Rédige une idée de publication prête à poster pour l'Auberge Ramstein.\nCatégorie : ${draftPost.type}\nCréneau : ${draftPost.day} à ${draftPost.time}\nPlateforme : ${PLATFORM_LABELS[draftPost.platform]}${draftPost.note ? `\nNote de l'équipe : ${draftPost.note}` : ''}`;

    try {
      const suggestion = await callGeminiText({ prompt, systemInstruction });
      setDraftPost((prev) => (prev ? { ...prev, text: suggestion } : prev));
      showToast('Texte proposé par l’IA !');
    } catch (err: unknown) {
      setEditorError(
        err instanceof Error
          ? err.message
          : "Impossible de générer une suggestion pour le moment."
      );
    } finally {
      setIsAiAssisting(false);
    }
  };

  const renderEditorForm = () => {
    if (!draftPost) return null;

    return (
      <div className="bg-stone-900 border border-amber-600/50 rounded-2xl p-5 space-y-4 shadow-lg">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-800">
          <span className="text-sm font-serif font-bold text-amber-200 flex items-center gap-2">
            <Edit3 className="w-4 h-4 text-amber-400" />
            {isCreatingNew
              ? 'Nouvelle publication'
              : 'Modifier la publication'}
          </span>
          <button
            type="button"
            onClick={cancelEdit}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-200 hover:bg-stone-800 transition-colors"
            title="Fermer l'éditeur"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="text-[11px] font-medium text-stone-400 mb-1 flex items-center gap-1">
              <Calendar className="w-3 h-3 text-amber-500" /> Jour / Date
            </label>
            <input
              type="text"
              value={draftPost.day}
              onChange={(e) =>
                setDraftPost({ ...draftPost, day: e.target.value })
              }
              placeholder="Ex: Vendredi 12 déc."
              className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-200 focus:outline-none focus:border-amber-600"
            />
          </div>

          <div>
            <label className="text-[11px] font-medium text-stone-400 mb-1 flex items-center gap-1">
              <Clock className="w-3 h-3 text-amber-500" /> Heure
            </label>
            <input
              type="time"
              value={draftPost.time}
              onChange={(e) =>
                setDraftPost({ ...draftPost, time: e.target.value })
              }
              className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-200 focus:outline-none focus:border-amber-600"
            />
          </div>

          <div>
            <label className="text-[11px] font-medium text-stone-400 mb-1 flex items-center gap-1">
              <Tag className="w-3 h-3 text-amber-500" /> Catégorie
            </label>
            <input
              type="text"
              list="ramstein-planner-categories"
              value={draftPost.type}
              onChange={(e) =>
                setDraftPost({ ...draftPost, type: e.target.value })
              }
              placeholder="Ex: Menu du Marché"
              className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-200 focus:outline-none focus:border-amber-600"
            />
            <datalist id="ramstein-planner-categories">
              {CATEGORY_SUGGESTIONS.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-stone-400 mb-1">
              Statut
            </label>
            <select
              value={draftPost.status}
              onChange={(e) =>
                setDraftPost({
                  ...draftPost,
                  status: e.target.value as PlannerStatus,
                })
              }
              className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-200 focus:outline-none focus:border-amber-600"
            >
              <option value="draft">Brouillon</option>
              <option value="ready">Prêt à publier</option>
              <option value="published">Publié</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-stone-400 mb-1.5">
            Réseau ciblé
          </label>
          <div className="flex flex-wrap gap-2">
            {(['both', 'instagram', 'facebook'] as PlannerPlatform[]).map(
              (plat) => (
                <button
                  key={plat}
                  type="button"
                  onClick={() => setDraftPost({ ...draftPost, platform: plat })}
                  className={`px-3 py-1.5 rounded-lg text-xs border transition-colors ${
                    draftPost.platform === plat
                      ? 'bg-amber-600/20 text-amber-300 border-amber-600/50'
                      : 'bg-stone-950 text-stone-400 border-stone-800 hover:border-stone-700'
                  }`}
                >
                  {PLATFORM_LABELS[plat]}
                </button>
              )
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[11px] font-medium text-stone-400">
              Texte de la publication ({draftPost.text.length} caractères)
            </label>
            <button
              type="button"
              onClick={handleAiPolishDraft}
              disabled={isAiAssisting}
              className="text-[11px] px-2.5 py-1 rounded-lg bg-amber-950/50 hover:bg-amber-900/60 text-amber-300 border border-amber-700/50 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {isAiAssisting ? (
                <RefreshCw className="w-3 h-3 animate-spin" />
              ) : (
                <Sparkles className="w-3 h-3" />
              )}
              <span>
                {draftPost.text.trim()
                  ? "Améliorer avec l'IA"
                  : "Rédiger avec l'IA"}
              </span>
            </button>
          </div>
          <textarea
            rows={5}
            value={draftPost.text}
            onChange={(e) =>
              setDraftPost({ ...draftPost, text: e.target.value })
            }
            placeholder="Rédigez votre publication Instagram / Facebook ici..."
            className="w-full bg-stone-950 border border-stone-800 rounded-xl p-3 text-xs text-stone-200 placeholder-stone-600 leading-relaxed focus:outline-none focus:border-amber-600"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-stone-400 mb-1">
              Hashtags
            </label>
            <input
              type="text"
              value={draftPost.hashtags}
              onChange={(e) =>
                setDraftPost({ ...draftPost, hashtags: e.target.value })
              }
              placeholder="#AubergeRamstein #Scherwiller"
              className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-xs text-amber-400 font-mono focus:outline-none focus:border-amber-600"
            />
          </div>

          <div>
            <label className="text-[11px] font-medium text-stone-400 mb-1 flex items-center gap-1">
              <StickyNote className="w-3 h-3 text-amber-500" /> Note interne
              (visuel, rappel...)
            </label>
            <input
              type="text"
              value={draftPost.note || ''}
              onChange={(e) =>
                setDraftPost({ ...draftPost, note: e.target.value })
              }
              placeholder="Ex: Poster avec le visuel 4:5 du jeudi"
              className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-300 placeholder-stone-600 focus:outline-none focus:border-amber-600"
            />
          </div>
        </div>

        {editorError && (
          <div className="bg-red-950/40 border border-red-800/50 rounded-xl p-3 flex items-start gap-2 text-xs text-red-200">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{editorError}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={cancelEdit}
            className="px-4 py-2 rounded-xl bg-stone-950 hover:bg-stone-800 text-stone-300 border border-stone-800 text-xs font-medium transition-colors"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={saveDraft}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white text-xs font-medium inline-flex items-center gap-1.5 shadow transition-all"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Enregistrer</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-stone-950 p-6 rounded-2xl border border-stone-800 shadow-md space-y-6">
        {/* Header & Primary Actions */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-stone-800">
          <div>
            <h3 className="text-base font-serif font-bold text-stone-100">
              Planificateur Éditorial Meta
            </h3>
            <p className="text-xs text-stone-400 mt-0.5">
              Créez, modifiez, organisez et copiez vos publications avant de les
              planifier dans Meta Business Suite. Vos modifications sont
              sauvegardées automatiquement.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={startCreate}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white font-medium text-xs rounded-xl shadow inline-flex items-center gap-1.5 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Nouvelle publication</span>
            </button>

            {posts.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3.5 py-2 bg-stone-900 hover:bg-stone-800 text-stone-200 border border-stone-700 font-medium text-xs rounded-xl inline-flex items-center gap-1.5 transition-all"
              >
                <Download className="w-3.5 h-3.5 text-amber-400" />
                <span>Export CSV</span>
              </button>
            )}

            <a
              href="https://business.facebook.com/"
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2 bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-600 hover:to-indigo-600 text-white font-medium text-xs rounded-xl shadow inline-flex items-center gap-2"
            >
              <Share2 className="w-4 h-4" /> Ouvrir Meta Business Suite
            </a>
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: `Toutes (${counts.all})` },
              { id: 'draft', label: `Brouillons (${counts.draft})` },
              { id: 'ready', label: `Prêtes (${counts.ready})` },
              { id: 'published', label: `Publiées (${counts.published})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-full text-xs border transition-colors ${
                statusFilter === tab.id
                  ? 'bg-amber-600/20 text-amber-300 border-amber-600/40'
                  : 'bg-stone-900 text-stone-400 border-stone-800 hover:border-stone-700 hover:text-stone-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* New Post Editor */}
        {isCreatingNew && draftPost && renderEditorForm()}

        {/* Post Cards Grid */}
        {filteredPosts.length === 0 ? (
          <div className="text-center py-14 border border-dashed border-stone-800 rounded-2xl bg-stone-900/30 space-y-3">
            <Calendar className="w-9 h-9 mx-auto text-stone-600" />
            <p className="text-xs text-stone-400">
              {posts.length === 0
                ? 'Aucune publication planifiée pour le moment.'
                : 'Aucune publication ne correspond à ce filtre.'}
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={startCreate}
                className="px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-white text-xs font-medium rounded-xl inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Créer une publication</span>
              </button>
              {posts.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    persistPosts(DEFAULT_POSTS);
                    showToast('Modèles de base rechargés.');
                  }}
                  className="px-3.5 py-2 bg-stone-900 hover:bg-stone-800 text-stone-300 border border-stone-700 text-xs font-medium rounded-xl"
                >
                  Charger les exemples
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredPosts.map((post) => {
              if (!isCreatingNew && editingId === post.id) {
                return (
                  <div key={post.id} className="md:col-span-2">
                    {renderEditorForm()}
                  </div>
                );
              }

              const fullCopyText = post.hashtags
                ? `${post.text}\n\n${post.hashtags}`
                : post.text;
              const statusMeta = STATUS_META[post.status];

              return (
                <div
                  key={post.id}
                  className="bg-stone-900 border border-stone-800 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-stone-700 transition-colors"
                >
                  <div className="space-y-3.5">
                    {/* Top row: schedule + status */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-amber-400 bg-amber-950/40 px-2.5 py-1 rounded-md border border-amber-800/40">
                        {post.day} • {post.time}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] bg-stone-950 text-stone-400 px-2 py-0.5 rounded border border-stone-800">
                          {post.type}
                        </span>
                        <button
                          type="button"
                          onClick={() => cycleStatus(post)}
                          title="Cliquer pour changer le statut"
                          className={`text-[10px] px-2 py-0.5 rounded border transition-opacity hover:opacity-85 ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </button>
                      </div>
                    </div>

                    <div className="text-[10px] uppercase tracking-wider text-stone-500 font-medium">
                      {PLATFORM_LABELS[post.platform]}
                    </div>

                    <p className="text-xs text-stone-200 leading-relaxed whitespace-pre-wrap">
                      {post.text}
                    </p>

                    {post.hashtags && (
                      <div className="text-[11px] text-amber-500 font-mono break-words">
                        {post.hashtags}
                      </div>
                    )}

                    {post.note && (
                      <div className="bg-stone-950/70 border border-stone-800/80 rounded-lg px-2.5 py-2 text-[11px] text-stone-400 flex items-start gap-1.5">
                        <StickyNote className="w-3.5 h-3.5 text-amber-500/80 shrink-0 mt-0.5" />
                        <span>{post.note}</span>
                      </div>
                    )}
                  </div>

                  {/* Card actions */}
                  <div className="space-y-2 pt-3 border-t border-stone-800/80">
                    <button
                      type="button"
                      onClick={() => handleCopy(fullCopyText, `plan-${post.id}`)}
                      className="w-full py-2 bg-stone-950 hover:bg-stone-800 text-stone-200 text-xs rounded-lg border border-stone-700 flex items-center justify-center gap-2 transition-all"
                    >
                      {copiedId === `plan-${post.id}` ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-300">
                            Copié pour Meta Suite !
                          </span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-amber-400" />
                          <span>Copier pour Meta Suite</span>
                        </>
                      )}
                    </button>

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(post)}
                        className="py-1.5 bg-stone-950/70 hover:bg-stone-800 text-stone-300 text-[11px] rounded-lg border border-stone-800 flex items-center justify-center gap-1 transition-colors"
                      >
                        <Edit3 className="w-3 h-3 text-amber-400" />
                        <span>Modifier</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicatePost(post)}
                        className="py-1.5 bg-stone-950/70 hover:bg-stone-800 text-stone-300 text-[11px] rounded-lg border border-stone-800 flex items-center justify-center gap-1 transition-colors"
                      >
                        <Copy className="w-3 h-3 text-stone-400" />
                        <span>Dupliquer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePost(post.id)}
                        className="py-1.5 bg-stone-950/70 hover:bg-red-950/60 text-stone-400 hover:text-red-300 text-[11px] rounded-lg border border-stone-800 flex items-center justify-center gap-1 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Supprimer</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

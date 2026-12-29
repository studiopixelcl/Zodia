'use client';

import React, { useState, useEffect } from 'react';
import {
  Newspaper,
  Trash2,
  RefreshCw,
  Clock,
  MessageCircle,
  Heart,
  Sparkles,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { apiFetch } from '../../../lib/api';
import { ViewportPortal } from '../../../components/ui/ViewportPortal';

export default function AdminContentPage() {
  const [activeTab, setActiveTab] = useState('posts'); // 'posts' | 'stories' | 'comments'
  const [posts, setPosts] = useState([]);
  const [stories, setStories] = useState([]);
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [confirmTarget, setConfirmTarget] = useState(null); // { type: 'post'|'story', id, label }
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const fetchContent = async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/admin/content');
      const data = await res.json();
      setPosts(data.posts || []);
      setStories(data.stories || []);
      setComments(data.comments || []);
    } catch (e) {
      console.error('Error loading content:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchContent();
  }, []);

  const handleConfirmDelete = async () => {
    if (!confirmTarget) return;
    setDeleting(true);
    try {
      const res = await apiFetch(
        `/api/admin/content?type=${encodeURIComponent(confirmTarget.type)}&id=${encodeURIComponent(confirmTarget.id)}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        if (confirmTarget.type === 'post') {
          setPosts(prev => prev.filter(p => p.id !== confirmTarget.id));
        } else if (confirmTarget.type === 'comment') {
          setComments(prev => prev.filter(c => c.id !== confirmTarget.id));
        } else {
          setStories(prev => prev.filter(s => s.id !== confirmTarget.id));
        }
        setFeedback({ type: 'success', text: 'Contenido eliminado correctamente de la red.' });
      } else {
        setFeedback({ type: 'error', text: 'No se pudo eliminar el contenido.' });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Error de conexión al eliminar.' });
    } finally {
      setDeleting(false);
      setConfirmTarget(null);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-wide flex items-center gap-2.5">
            <Newspaper className="w-6 h-6 text-purple-400" />
            <span>Moderación de Muro e Historias</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Supervisa publicaciones del Muro Cósmico e Historias efímeras de 24 horas activas en Zodia.
          </p>
        </div>

        <button
          onClick={fetchContent}
          disabled={loading}
          className="self-start md:self-auto flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualizar Contenido
        </button>
      </div>

      {feedback && (
        <div className={`p-3.5 rounded-xl text-xs flex items-center gap-2.5 border ${
          feedback.type === 'success'
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
        }`}>
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-slate-800 gap-4">
        <button
          onClick={() => setActiveTab('posts')}
          className={`pb-3 px-2 text-xs font-semibold border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'posts'
              ? 'border-purple-400 text-purple-300'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <Newspaper className="w-4 h-4" />
          <span>Publicaciones del Muro ({posts.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('stories')}
          className={`pb-3 px-2 text-xs font-semibold border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'stories'
              ? 'border-cyan-400 text-cyan-300'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Historias 24h Activas ({stories.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('comments')}
          className={`pb-3 px-2 text-xs font-semibold border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'comments'
              ? 'border-amber-400 text-amber-300'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <MessageCircle className="w-4 h-4" />
          <span>Comentarios ({comments.length})</span>
        </button>
      </div>

      {loading ? (
        <div className="p-12 text-center text-xs text-slate-400">
          <Sparkles className="w-6 h-6 animate-spin mx-auto mb-2 text-purple-400" />
          Cargando contenido de la comunidad...
        </div>
      ) : activeTab === 'posts' ? (
        posts.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500 bg-[#0a0e22] rounded-2xl border border-slate-800">
            No hay publicaciones en el Muro Cósmico.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {posts.map((post) => (
              <div key={post.id} className="bg-[#0a0e22] border border-slate-800/80 rounded-2xl p-4 flex flex-col justify-between gap-3">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={post.author_image}
                        alt={post.author_name}
                        className="w-9 h-9 rounded-full object-cover border border-cyan-500/40 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{post.author_name}</div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {post.author_sign} • {post.vibe_tag}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => setConfirmTarget({ type: 'post', id: post.id, label: `publicación de ${post.author_name}` })}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition-colors shrink-0"
                      title="Eliminar publicación"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {post.content}
                  </p>

                  {post.media_url && (
                    <img
                      src={post.media_url}
                      alt="Adjunto"
                      className="w-full max-h-56 object-cover rounded-xl border border-slate-800"
                      loading="lazy"
                    />
                  )}
                </div>

                <div className="pt-2 border-t border-slate-800/70 flex items-center justify-between text-[10px] text-slate-400 font-mono">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1"><Heart className="w-3 h-3 text-pink-400" /> {post.reactionsCount || 0}</span>
                    <span className="flex items-center gap-1"><MessageCircle className="w-3 h-3 text-cyan-400" /> {post.commentsCount || 0}</span>
                  </div>
                  <span>{post.created_at ? new Date(post.created_at).toLocaleString('es-CL') : ''}</span>
                </div>
              </div>
            ))}
          </div>
        )
      ) : activeTab === 'stories' ? (
        stories.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500 bg-[#0a0e22] rounded-2xl border border-slate-800">
            No hay historias activas en las últimas 24 horas.
          </div>
        ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {stories.map((story) => (
            <div key={story.id} className="bg-[#0a0e22] border border-slate-800/80 rounded-2xl overflow-hidden flex flex-col justify-between">
              <div className="relative aspect-[3/4] bg-slate-950 flex items-center justify-center">
                {story.media_url ? (
                  <img
                    src={story.media_url}
                    alt={story.author_name}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="p-4 text-center text-xs text-slate-300 italic">
                    "{story.caption}"
                  </div>
                )}
                <button
                  onClick={() => setConfirmTarget({ type: 'story', id: story.id, label: `historia de ${story.author_name}` })}
                  className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-black/75 hover:bg-rose-600 text-white transition"
                  title="Eliminar historia"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="p-3 space-y-1">
                <div className="flex items-center gap-2">
                  <img src={story.author_image} alt={story.author_name} className="w-6 h-6 rounded-full object-cover" />
                  <span className="text-xs font-semibold text-white truncate">{story.author_name}</span>
                </div>
                {story.caption && <p className="text-[11px] text-slate-300 line-clamp-2">{story.caption}</p>}
                <p className="text-[9px] text-slate-500 font-mono">
                  Expira: {story.expires_at ? new Date(story.expires_at).toLocaleString('es-CL') : ''}
                </p>
              </div>
            </div>
          ))}
        </div>
        )
      ) : null}

      {!loading && activeTab === 'comments' && (
        comments.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500 glass-panel rounded-2xl">
            No hay comentarios recientes en el muro.
          </div>
        ) : (
          <div className="glass-panel rounded-2xl divide-y divide-white/[0.06] overflow-hidden">
            {comments.map((c) => (
              <div key={c.id} className="p-4 flex items-start justify-between gap-3 hover:bg-white/[0.02]">
                <div className="flex items-start gap-3 min-w-0">
                  <img src={c.author_image} alt={c.author_name} className="w-8 h-8 rounded-full object-cover shrink-0 border border-white/10" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">
                      {c.author_name} <span className="text-[10px] text-slate-400 font-normal">· {c.author_sign || ''}</span>
                    </div>
                    <p className="text-xs text-slate-200 mt-0.5 break-words">{c.content}</p>
                    {c.post_preview && (
                      <p className="text-[10px] text-slate-500 mt-1 truncate">En: “{c.post_preview}”</p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmTarget({ type: 'comment', id: c.id, label: `comentario de ${c.author_name}` })}
                  className="p-2 rounded-lg bg-white/[0.05] hover:bg-rose-600 text-slate-300 hover:text-white transition shrink-0"
                  title="Eliminar comentario"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )
      )}

      {/* Modal de Confirmación */}
      {confirmTarget && (
        <ViewportPortal>
        <div className="safe-modal fixed inset-0 w-screen h-[100dvh] z-[99999] bg-black/75 backdrop-blur-sm flex items-center justify-center">
          <div className="w-full max-w-sm bg-[#0c1228] border border-rose-500/30 rounded-2xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white">Confirmar Eliminación</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              ¿Deseas eliminar permanentemente la <strong className="text-white">{confirmTarget.label}</strong>?
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmTarget(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
              >
                {deleting ? 'Eliminando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
        </ViewportPortal>
      )}
    </div>
  );
}

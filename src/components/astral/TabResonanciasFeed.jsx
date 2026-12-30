"use client";
import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Sparkles, Heart, Compass, Send, MessageCircle, Image as ImageIcon,
  Share2, Filter, RotateCcw, Check, Plus, Loader2, Camera, X, Trash2,
  Maximize2, BarChart2, Music, Disc, MoreHorizontal, Bookmark, Edit3,
  EyeOff, User, ShieldCheck, MapPin, ChevronLeft, ChevronRight, Smile, Search, Flag
} from 'lucide-react';
import { FeedPostSkeleton } from '../ui/CosmicSkeleton';
import { ZodiacBadge } from './ZodiacBadge';
import { AstralPortalModal } from './AstralPortalModal';
import { AstralSynastryModal } from './AstralSynastryModal';
import { ViewportPortal } from '../ui/ViewportPortal';
import { ReportUserModal } from '../ui/ReportUserModal';
import { apiFetch } from '../../lib/api';
import { readSwrCache, writeSwrCache } from '../../lib/swr-cache';
import { resolveAstralImage, extractRealPhotos } from '../../lib/astral-avatar';
import { playSwipeLikeSound, playMessageSentSound, triggerHaptic } from '../../lib/sound-effects';
import { AstralStoriesRail } from './AstralStoriesRail';
import { compressImage } from '../../lib/media-processor';
import { DailyCosmicCapsule } from './DailyCosmicCapsule';
import { recordGamificationAction } from '../../lib/gamification';

const TOPIC_TAGS = [
  '✨ Reflexión',
  '📸 Momento',
  '💖 Amor & Citas',
  '🔮 Astrología',
  '🎵 Música',
  '❓ Pregunta'
];

const ELEMENT_FILTERS = [
  { id: 'Todos', label: 'Todos' },
  { id: 'Fuego', label: '🔥 Fuego' },
  { id: 'Tierra', label: '🌱 Tierra' },
  { id: 'Aire', label: '💨 Aire' },
  { id: 'Agua', label: '🌊 Agua' }
];

const REACTION_CATALOG = [
  { type: 'love', emoji: '❤️', label: 'Me encanta', activeClass: 'bg-pink-500/25 text-pink-200 border-pink-400/50' },
  { type: 'laugh', emoji: '😂', label: 'Risa', activeClass: 'bg-yellow-500/25 text-yellow-200 border-yellow-400/50' },
  { type: 'fire', emoji: '🔥', label: 'Fuego', activeClass: 'bg-amber-500/25 text-amber-200 border-amber-400/50' },
  { type: 'resonate', emoji: '✨', label: 'Conecto', activeClass: 'bg-cyan-500/25 text-cyan-200 border-cyan-400/50' },
  { type: 'cosmos', emoji: '🔮', label: 'Místico', activeClass: 'bg-purple-500/25 text-purple-200 border-purple-400/50' }
];

function getCompatibleElements(myElement) {
  switch ((myElement || '').toLowerCase()) {
    case 'fuego': return new Set(['fuego', 'aire']);
    case 'aire': return new Set(['aire', 'fuego']);
    case 'tierra': return new Set(['tierra', 'agua']);
    case 'agua': return new Set(['agua', 'tierra']);
    default: return new Set(['fuego', 'tierra', 'aire', 'agua']);
  }
}

function parseUtcDate(raw) {
  if (!raw) return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
  const s = String(raw).trim();
  if (!s) return null;
  let normalized = s;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) {
    normalized = s.replace(' ', 'T') + 'Z';
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) {
    normalized = s + 'Z';
  }
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatTimeAgo(dateString) {
  const past = parseUtcDate(dateString);
  if (!past) return 'Reciente';
  const diffSecs = Math.max(0, Math.floor((Date.now() - past.getTime()) / 1000));

  if (diffSecs < 60) return 'Ahora';
  const diffMins = Math.floor(diffSecs / 60);
  if (diffMins < 60) return `hace ${diffMins} min`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Ayer';
  if (diffDays < 7) return `hace ${diffDays} días`;
  return past.toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });
}

export function TabResonanciasFeed({ profile, currentUser, onNavigateToUser }) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMorePosts, setHasMorePosts] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);

  // Navegación principal simplificada: 'para_ti' | 'afines' | 'guardados' | 'mios'
  const [activeFeedTab, setActiveFeedTab] = useState('para_ti');
  const [showFiltersDrawer, setShowFiltersDrawer] = useState(false);
  const [selectedVibe, setSelectedVibe] = useState('Todos');
  const [selectedElement, setSelectedElement] = useState('Todos');
  const [authorFilterUser, setAuthorFilterUser] = useState(null); // { id, name }

  // Guardados y ocultos persistidos localmente + sincronizados con D1
  const [savedPostIds, setSavedPostIds] = useState([]);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [hiddenPostIds, setHiddenPostIds] = useState([]);
  const [expandedTextIds, setExpandedTextIds] = useState({});

  // Modal de creación / edición de publicación
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [editingPost, setEditingPost] = useState(null);
  const [newContent, setNewContent] = useState('');
  const [newVibeTag, setNewVibeTag] = useState(TOPIC_TAGS[0]);
  const [publishing, setPublishing] = useState(false);
  const [publishStatusText, setPublishStatusText] = useState('');

  // Carga de foto desde dispositivo
  const [selectedPhotoFile, setSelectedPhotoFile] = useState(null);
  const [selectedPhotoPreview, setSelectedPhotoPreview] = useState(null);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);

  // Encuesta opcional en el composer
  const [showPollCreator, setShowPollCreator] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [localPollVotes, setLocalPollVotes] = useState({});

  // Música opcional en el composer
  const [showMusicInput, setShowMusicInput] = useState(false);
  const [musicTitle, setMusicTitle] = useState('');
  const [musicArtist, setMusicArtist] = useState('');

  const galleryInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  // Guía diaria en modal limpio (no empuja el muro hacia abajo)
  const [showDailyGuideModal, setShowDailyGuideModal] = useState(false);

  // Selector rápido de reacciones por post
  const [reactionPickerPostId, setReactionPickerPostId] = useState(null);

  // Menú de opciones (•••) de publicación y confirmación de borrado
  const [menuPost, setMenuPost] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [postToDelete, setPostToDelete] = useState(null);
  const [isDeletingPost, setIsDeletingPost] = useState(false);

  // Comentarios
  const [openCommentsPostId, setOpenCommentsPostId] = useState(null);
  const [postCommentsMap, setPostCommentsMap] = useState({});
  const [commentInputs, setCommentInputs] = useState({});
  const [loadingCommentsPostId, setLoadingCommentsPostId] = useState(null);

  // Visor Lightbox de imagen
  const [activeLightboxPost, setActiveLightboxPost] = useState(null);

  // Ficha de Perfil & Compatibilidad al tocar un autor en el Muro o en Historias
  const [inspectedUser, setInspectedUser] = useState(null);
  const [loadingInspectedUser, setLoadingInspectedUser] = useState(false);
  const [inspectedPhotoIdx, setInspectedPhotoIdx] = useState(0);
  const [likeFeedbackState, setLikeFeedbackState] = useState(null); // null | 'sending' | 'liked' | 'matched'
  const [showSynastryForInspected, setShowSynastryForInspected] = useState(false);

  // Toast ligero
  const [toastMessage, setToastMessage] = useState(null);
  const toastTimeoutRef = useRef(null);

  const showToast = (message, type = 'info') => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToastMessage({ message, type });
    toastTimeoutRef.current = setTimeout(() => setToastMessage(null), 3200);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      setSavedPostIds(JSON.parse(localStorage.getItem('zodia_saved_posts_v1') || '[]'));
      setHiddenPostIds(JSON.parse(localStorage.getItem('zodia_hidden_posts_v1') || '[]'));
      setLocalPollVotes(JSON.parse(localStorage.getItem('zodia_feed_poll_votes') || '{}'));
    } catch {}
  }, []);

  useEffect(() => {
    const handleBadgeUnlocked = (e) => {
      const badge = e.detail;
      if (badge) {
        showToast(`¡Insignia desbloqueada: ${badge.icon} ${badge.title}!`, 'success');
        triggerHaptic('celebration');
      }
    };
    window.addEventListener('zodia-badge-unlocked', handleBadgeUnlocked);
    return () => window.removeEventListener('zodia-badge-unlocked', handleBadgeUnlocked);
  }, []);

  const myUserId = profile?.user_id || currentUser?.id || '';
  const myInterestsSet = useMemo(() => {
    const raw = profile?.interests;
    let arr = [];
    if (Array.isArray(raw)) arr = raw;
    else if (typeof raw === 'string' && raw.trim().startsWith('[')) {
      try { arr = JSON.parse(raw) || []; } catch {}
    } else if (typeof raw === 'string') {
      arr = raw.split(',').map(x => x.trim()).filter(Boolean);
    }
    return new Set(arr.map(i => String(i).toLowerCase()));
  }, [profile?.interests]);

  const fetchFeed = async (isManual = false) => {
    try {
      const cached = !isManual ? readSwrCache('feed_posts_all') : null;
      if (isManual) {
        setRefreshing(true);
      } else if (cached && Array.isArray(cached) && cached.length > 0) {
        setPosts(cached);
        setLoading(false);
      } else {
        setLoading(true);
      }

      const res = await apiFetch('/api/feed');
      if (res.ok) {
        const data = await res.json();
        const loadedPosts = Array.isArray(data.posts) ? data.posts : [];
        writeSwrCache('feed_posts_all', loadedPosts);
        setPosts(loadedPosts);
        setHasMorePosts(Boolean(data.hasMore));
        setNextCursor(data.nextCursor || null);
        // Sincronizar guardados reales desde D1 si existen
        const cloudSaved = loadedPosts.filter(p => p.is_bookmarked).map(p => p.id);
        if (cloudSaved.length > 0) {
          setSavedPostIds(prev => {
            const merged = Array.from(new Set([...prev, ...cloudSaved]));
            try { localStorage.setItem('zodia_saved_posts_v1', JSON.stringify(merged)); } catch {}
            return merged;
          });
        }
        if (isManual) showToast('Muro actualizado ✨', 'success');
      }
    } catch (err) {
      console.error("Error al cargar feed:", err);
      if (!readSwrCache('feed_posts_all')) showToast('Error al cargar el muro', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadMoreRef = useRef(null);
  const loadMorePostsRef = useRef(null);

  const loadMorePosts = async () => {
    if (!hasMorePosts || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await apiFetch(`/api/feed?before=${encodeURIComponent(nextCursor)}&limit=40`);
      if (res.ok) {
        const data = await res.json();
        const extra = Array.isArray(data.posts) ? data.posts : [];
        setPosts(prev => {
          const existingIds = new Set(prev.map(p => p.id));
          return [...prev, ...extra.filter(p => !existingIds.has(p.id))];
        });
        setHasMorePosts(Boolean(data.hasMore));
        setNextCursor(data.nextCursor || null);
      }
    } catch {
      showToast('No se pudieron cargar más publicaciones', 'error');
    } finally {
      setLoadingMore(false);
    }
  };
  loadMorePostsRef.current = loadMorePosts;

  useEffect(() => {
    if (!hasMorePosts || activeFeedTab !== 'para_ti' || searchQuery.trim()) return;
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMorePostsRef.current?.();
        }
      },
      { rootMargin: '220px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMorePosts, activeFeedTab, searchQuery, nextCursor]);

  useEffect(() => {
    fetchFeed();
  }, []);

  const isMyPost = (post) => {
    if (post.is_mine) return true;
    const currentId = profile?.user_id || currentUser?.id;
    return Boolean(currentId && post.user_id === currentId);
  };

  // Filtrado rápido e instantáneo en cliente según pestaña y filtros activos
  const visiblePosts = useMemo(() => {
    const compatibleElems = getCompatibleElements(profile?.element);
    const hiddenSet = new Set(hiddenPostIds);
    const savedSet = new Set(savedPostIds);
    const cleanVibe = selectedVibe !== 'Todos'
      ? selectedVibe.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑ ]/g, '').trim().toLowerCase()
      : '';

    return posts.filter(p => {
      if (hiddenSet.has(p.id)) return false;

      if (authorFilterUser?.id) {
        return p.user_id === authorFilterUser.id;
      }

      if (activeFeedTab === 'mios' && !isMyPost(p)) return false;
      if (activeFeedTab === 'guardados' && !savedSet.has(p.id)) return false;
      if (activeFeedTab === 'afines') {
        const elem = (p.author_element || '').toLowerCase();
        if (elem && !compatibleElems.has(elem) && !isMyPost(p)) return false;
      }

      if (cleanVibe && !(p.vibe_tag || '').toLowerCase().includes(cleanVibe)) {
        return false;
      }

      if (selectedElement !== 'Todos' && (p.author_element || '').toLowerCase() !== selectedElement.toLowerCase()) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${p.content || ''} ${p.author_name || ''} ${p.author_sign || ''} ${p.vibe_tag || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [posts, activeFeedTab, selectedVibe, selectedElement, authorFilterUser, savedPostIds, hiddenPostIds, profile?.element, searchQuery]);

  const activeFiltersCount = (selectedVibe !== 'Todos' ? 1 : 0) + (selectedElement !== 'Todos' ? 1 : 0);

  // ── Inspeccionar Perfil de un Autor sin abandonar el Muro ───────────────────
  const handleInspectUser = async (targetUserId) => {
    if (!targetUserId) return;
    if (targetUserId === myUserId || targetUserId === currentUser?.raw_id) {
      setActiveFeedTab('mios');
      setAuthorFilterUser(null);
      showToast('Mostrando tus publicaciones', 'info');
      return;
    }

    setLoadingInspectedUser(true);
    setInspectedPhotoIdx(0);
    setLikeFeedbackState(null);
    setInspectedUser({ id: targetUserId, name: 'Cargando perfil...' });

    try {
      const res = await apiFetch(`/api/vinculos?userId=${encodeURIComponent(targetUserId)}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.user) {
          setInspectedUser(data.user);
        }
      }
    } catch (err) {
      console.error('Error cargando perfil desde el muro:', err);
    } finally {
      setLoadingInspectedUser(false);
    }
  };

  const handleSendLikeToInspected = async () => {
    if (!inspectedUser?.id || likeFeedbackState === 'sending') return;
    setLikeFeedbackState('sending');
    playSwipeLikeSound();
    try {
      const res = await apiFetch('/api/interactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUserId: inspectedUser.id,
          type: 'like'
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setLikeFeedbackState(data?.isMatch ? 'matched' : 'liked');
        showToast(
          data?.isMatch
            ? `¡Hiciste Match con ${inspectedUser.name}! ✨`
            : `Le enviaste un Like a ${inspectedUser.name} 💖`,
          'success'
        );
      } else {
        setLikeFeedbackState(null);
        showToast(data?.error || 'No se pudo enviar el Like.', 'error');
      }
    } catch {
      setLikeFeedbackState(null);
      showToast('Error de conexión.', 'error');
    }
  };

  // ── Composer: Crear o Editar Publicación ────────────────────────────────────
  const resetComposer = () => {
    setEditingPost(null);
    setNewContent('');
    setNewVibeTag(TOPIC_TAGS[0]);
    setSelectedPhotoFile(null);
    setSelectedPhotoPreview(null);
    setShowPollCreator(false);
    setPollQuestion('');
    setPollOptions(['', '']);
    setShowMusicInput(false);
    setMusicTitle('');
    setMusicArtist('');
  };

  const openNewComposer = (mode = 'text') => {
    resetComposer();
    setIsComposerOpen(true);
    if (mode === 'poll') {
      setShowPollCreator(true);
      setNewVibeTag('❓ Pregunta');
    } else if (mode === 'photo') {
      setNewVibeTag('📸 Momento');
      setTimeout(() => galleryInputRef.current?.click(), 120);
    }
  };

  const openEditComposer = (post) => {
    resetComposer();
    setEditingPost(post);
    setNewContent(post.content || '');
    setNewVibeTag(post.vibe_tag || TOPIC_TAGS[0]);
    setIsComposerOpen(true);
  };

  const handlePhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!isComposerOpen) {
      resetComposer();
      setNewVibeTag('📸 Momento');
      setIsComposerOpen(true);
    }

    try {
      setIsProcessingPhoto(true);
      const compressed = await compressImage(file, 1500, 0.86);
      setSelectedPhotoFile(compressed.file);
      setSelectedPhotoPreview(compressed.previewUrl);
    } catch {
      setSelectedPhotoFile(file);
      const reader = new FileReader();
      reader.onload = ev => setSelectedPhotoPreview(ev.target.result);
      reader.readAsDataURL(file);
    } finally {
      setIsProcessingPhoto(false);
      if (e.target) e.target.value = '';
    }
  };

  const handlePublishOrUpdate = async (e) => {
    e.preventDefault();
    if (publishing) return;

    // Modo edición
    if (editingPost) {
      setPublishing(true);
      setPublishStatusText('Guardando cambios...');
      try {
        const res = await apiFetch('/api/feed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'edit_post',
            postId: editingPost.id,
            content: newContent.trim(),
            vibeTag: newVibeTag
          })
        });
        if (res.ok) {
          setPosts(prev => prev.map(p =>
            p.id === editingPost.id
              ? { ...p, content: newContent.trim(), vibe_tag: newVibeTag }
              : p
          ));
          setIsComposerOpen(false);
          resetComposer();
          showToast('Publicación actualizada ✨', 'success');
        } else {
          const err = await res.json().catch(() => ({}));
          showToast(err?.error || 'No se pudo actualizar.', 'error');
        }
      } catch {
        showToast('Error de conexión.', 'error');
      } finally {
        setPublishing(false);
        setPublishStatusText('');
      }
      return;
    }

    // Modo nueva publicación
    const hasText = Boolean(newContent.trim());
    const hasPhoto = Boolean(selectedPhotoFile);
    const validPollOpts = pollOptions.map(o => o.trim()).filter(Boolean);
    const hasPoll = showPollCreator && Boolean(pollQuestion.trim()) && validPollOpts.length >= 2;

    if (!hasText && !hasPhoto && !hasPoll) return;

    setPublishing(true);
    setPublishStatusText('Publicando...');
    triggerHaptic('light');

    let finalMediaUrl = null;

    try {
      if (selectedPhotoFile) {
        setPublishStatusText('Subiendo foto...');
        const formData = new FormData();
        formData.append('file', selectedPhotoFile);
        formData.append('type', 'photo');

        const uploadRes = await apiFetch('/api/upload', {
          method: 'POST',
          body: formData
        });
        const uploadData = await uploadRes.json().catch(() => ({}));
        if (!uploadRes.ok || !uploadData?.url) {
          showToast(uploadData?.error || 'No se pudo subir la foto.', 'error');
          setPublishing(false);
          setPublishStatusText('');
          return;
        }
        finalMediaUrl = uploadData.url;
      }

      const pollPayload = hasPoll ? {
        question: pollQuestion.trim(),
        options: validPollOpts
      } : null;

      const musicPayload = showMusicInput && musicTitle.trim() ? {
        title: musicTitle.trim(),
        artist: musicArtist.trim()
      } : null;

      const res = await apiFetch('/api/feed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_post',
          content: newContent.trim(),
          vibeTag: newVibeTag,
          mediaUrl: finalMediaUrl,
          poll: pollPayload,
          musicTrack: musicPayload,
          authorName: profile?.nombre_actual || profile?.user_name || currentUser?.name || 'Sintonizador',
          authorImage: profile?.user_image || currentUser?.image,
          authorSign: profile?.sign || 'Cosmos',
          authorElement: profile?.element || 'Éter'
        })
      });

      if (res.ok) {
        const data = await res.json();
        if (data.post) {
          playMessageSentSound();
          recordGamificationAction('post_created');
          setPosts(prev => [data.post, ...prev]);
          setIsComposerOpen(false);
          resetComposer();
          setActiveFeedTab('para_ti');
          setAuthorFilterUser(null);
          showToast('¡Publicado en el muro! ✨', 'success');
        }
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err?.error || 'No se pudo publicar.', 'error');
      }
    } catch (err) {
      console.error("Error publicando:", err);
      showToast('Error de conexión.', 'error');
    } finally {
      setPublishing(false);
      setPublishStatusText('');
    }
  };

  // ── Guardados (D1 + caché local), Ocultar y Eliminar Publicaciones ─────────
  const toggleSavePost = (postId) => {
    setSavedPostIds(prev => {
      const exists = prev.includes(postId);
      const next = exists ? prev.filter(id => id !== postId) : [...prev, postId];
      try { localStorage.setItem('zodia_saved_posts_v1', JSON.stringify(next)); } catch {}
      showToast(exists ? 'Quitado de guardados' : 'Guardado en tus favoritos 🔖', 'info');
      return next;
    });
    apiFetch('/api/feed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'bookmark', postId })
    }).catch(() => {});
  };

  const handleCommentLike = async (postId, commentId) => {
    triggerHaptic('light');
    setPostCommentsMap(prev => ({
      ...prev,
      [postId]: (prev[postId] || []).map(c => {
        if (c.id !== commentId) return c;
        const nextLiked = !c.liked_by_me;
        return {
          ...c,
          liked_by_me: nextLiked,
          likesCount: Math.max(0, Number(c.likesCount || 0) + (nextLiked ? 1 : -1))
        };
      })
    }));
    try {
      const res = await apiFetch('/api/feed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'react_comment', commentId })
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data.likesCount === 'number') {
          setPostCommentsMap(prev => ({
            ...prev,
            [postId]: (prev[postId] || []).map(c =>
              c.id === commentId ? { ...c, likesCount: data.likesCount, liked_by_me: Boolean(data.added) } : c
            )
          }));
        }
      }
    } catch {}
  };

  const hidePost = (postId) => {
    setHiddenPostIds(prev => {
      const next = [...prev, postId];
      try { localStorage.setItem('zodia_hidden_posts_v1', JSON.stringify(next)); } catch {}
      return next;
    });
    setMenuPost(null);
    showToast('Publicación ocultada de tu muro', 'info');
  };

  const confirmDeletePost = async () => {
    if (!postToDelete) return;
    setIsDeletingPost(true);
    try {
      const res = await apiFetch('/api/feed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete_post',
          postId: postToDelete.id
        })
      });
      if (res.ok) {
        setPosts(prev => prev.filter(p => p.id !== postToDelete.id));
        showToast('Publicación eliminada', 'info');
      } else {
        showToast('No se pudo eliminar la publicación.', 'error');
      }
    } catch {
      showToast('Error al eliminar.', 'error');
    } finally {
      setIsDeletingPost(false);
      setPostToDelete(null);
    }
  };

  // ── Reacciones, Votos y Comentarios ─────────────────────────────────────────
  const handleReaction = async (postId, reactionType) => {
    setReactionPickerPostId(null);
    playSwipeLikeSound();
    triggerHaptic('light');
    recordGamificationAction('reaction_given');

    setPosts(prev => prev.map(p => {
      if (p.id !== postId) return p;
      const userReactions = p.userReactions || [];
      const hasReacted = userReactions.includes(reactionType);
      const currentReactions = { ...(p.reactions || { resonate: 0, fire: 0, love: 0, cosmos: 0, laugh: 0 }) };

      if (hasReacted) {
        currentReactions[reactionType] = Math.max(0, (currentReactions[reactionType] || 1) - 1);
        return {
          ...p,
          reactions: currentReactions,
          userReactions: userReactions.filter(r => r !== reactionType)
        };
      }
      currentReactions[reactionType] = (currentReactions[reactionType] || 0) + 1;
      return {
        ...p,
        reactions: currentReactions,
        userReactions: [...userReactions, reactionType]
      };
    }));

    try {
      await apiFetch('/api/feed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'react',
          postId,
          type: reactionType
        })
      });
    } catch {}
  };

  const handleVotePoll = async (postId, optionId) => {
    const voterKey = myUserId || 'anon';
    triggerHaptic('medium');

    setLocalPollVotes(prev => {
      const next = { ...prev, [postId]: optionId };
      try { localStorage.setItem('zodia_feed_poll_votes', JSON.stringify(next)); } catch {}
      return next;
    });

    setPosts(prev => prev.map(p => {
      if (p.id !== postId || !p.poll) return p;
      const voters = { ...(p.poll.voters || {}) };
      const prevOptId = voters[voterKey];
      const nextOptions = p.poll.options.map(opt => {
        let count = opt.votes || 0;
        if (opt.id === prevOptId) count = Math.max(0, count - 1);
        if (opt.id === optionId) count += 1;
        return { ...opt, votes: count };
      });
      voters[voterKey] = optionId;
      return { ...p, poll: { ...p.poll, options: nextOptions, voters } };
    }));

    recordGamificationAction('poll_voted');

    try {
      const res = await apiFetch('/api/feed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'vote_poll', postId, optionId })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.poll) {
          setPosts(prev => prev.map(p => p.id === postId ? { ...p, poll: data.poll } : p));
        }
      }
    } catch {}
  };

  const handleSharePost = async (post) => {
    const baseUrl = typeof window !== 'undefined'
      ? `${window.location.origin}/zodia/dashboard?tab=feed&postId=${encodeURIComponent(post.id)}`
      : '';
    const shareText = post.content
      ? `"${post.content}" — ${post.author_name} en Zodia`
      : `Publicación de ${post.author_name} en Zodia`;

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'Zodia • Muro',
          text: shareText,
          url: baseUrl
        });
        return;
      } catch {}
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(`${shareText}\n${baseUrl}`);
        showToast('Enlace directo copiado al portapapeles', 'success');
      } catch {}
    }
  };

  const toggleComments = async (postId) => {
    if (openCommentsPostId === postId) {
      setOpenCommentsPostId(null);
      return;
    }
    setOpenCommentsPostId(postId);
    if (!postCommentsMap[postId]) {
      setLoadingCommentsPostId(postId);
      try {
        const res = await apiFetch('/api/feed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'get_comments', postId })
        });
        if (res.ok) {
          const data = await res.json();
          setPostCommentsMap(prev => ({ ...prev, [postId]: data.comments || [] }));
        }
      } catch {} finally {
        setLoadingCommentsPostId(null);
      }
    }
  };

  const handleSendComment = async (postId, e) => {
    e.preventDefault();
    const commentText = (commentInputs[postId] || '').trim();
    if (!commentText) return;

    setCommentInputs(prev => ({ ...prev, [postId]: '' }));
    const tempComment = {
      id: 'c_temp_' + Date.now(),
      post_id: postId,
      user_id: myUserId,
      author_name: profile?.nombre_actual || profile?.user_name || currentUser?.name || 'Tú',
      author_image: profile?.user_image || currentUser?.image,
      author_sign: profile?.sign || 'Cosmos',
      content: commentText,
      can_delete: true,
      created_at: new Date().toISOString()
    };

    setPostCommentsMap(prev => ({
      ...prev,
      [postId]: [...(prev[postId] || []), tempComment]
    }));
    setPosts(prev => prev.map(p => p.id === postId ? { ...p, commentsCount: (p.commentsCount || 0) + 1 } : p));
    playMessageSentSound();
    recordGamificationAction('comment_sent');

    try {
      const res = await apiFetch('/api/feed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'comment',
          postId,
          content: commentText,
          authorName: tempComment.author_name,
          authorImage: tempComment.author_image,
          authorSign: tempComment.author_sign
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.comment) {
          setPostCommentsMap(prev => ({
            ...prev,
            [postId]: (prev[postId] || []).map(c => c.id === tempComment.id ? data.comment : c)
          }));
        }
      }
    } catch {}
  };

  const handleDeleteComment = async (postId, commentId) => {
    if (!commentId || String(commentId).startsWith('c_temp_')) return;
    const prevComments = postCommentsMap[postId] || [];
    setPostCommentsMap(prev => ({
      ...prev,
      [postId]: (prev[postId] || []).filter(c => c.id !== commentId)
    }));
    setPosts(prev => prev.map(p => p.id === postId ? { ...p, commentsCount: Math.max(0, (p.commentsCount || 1) - 1) } : p));

    try {
      const res = await apiFetch('/api/feed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_comment', postId, commentId })
      });
      if (!res.ok) {
        setPostCommentsMap(prev => ({ ...prev, [postId]: prevComments }));
      }
    } catch {
      setPostCommentsMap(prev => ({ ...prev, [postId]: prevComments }));
    }
  };

  const inspectedGallery = inspectedUser
    ? extractRealPhotos(inspectedUser.photos, inspectedUser.image)
    : [];
  const inspectedSlides = inspectedGallery.length > 0
    ? inspectedGallery
    : (inspectedUser ? [resolveAstralImage(inspectedUser, 'card')] : []);

  return (
    <div
      onClick={() => {
        if (reactionPickerPostId) setReactionPickerPostId(null);
      }}
      className="space-y-3 max-w-xl mx-auto pb-12 px-1.5 sm:px-3 animate-fadeIn relative"
    >
      {/* Toast Flotante */}
      {toastMessage && (
        <ViewportPortal>
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[99999] animate-fadeIn pointer-events-none px-4">
            <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-[#0b1126]/95 border border-cyan-400/40 shadow-xl backdrop-blur-xl text-white text-xs font-medium">
              <Sparkles size={14} className="text-cyan-400 shrink-0" />
              <span>{toastMessage.message}</span>
            </div>
          </div>
        </ViewportPortal>
      )}

      {/* Inputs ocultos de archivos del dispositivo */}
      <input ref={galleryInputRef} type="file" accept="image/*" onChange={handlePhotoSelect} className="hidden" />
      <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handlePhotoSelect} className="hidden" />

      {/* ── 1. HISTORIAS 24H EN LA CIMA + ACCESO LIMPIO A LA GUÍA DE HOY ── */}
      <AstralStoriesRail
        currentUser={currentUser}
        profile={profile}
        onInspectUser={handleInspectUser}
        headerRight={
          <button
            type="button"
            onClick={() => setShowDailyGuideModal(true)}
            className="px-2.5 py-1 rounded-full bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-[10px] font-bold text-cyan-200 flex items-center gap-1 transition cursor-pointer"
          >
            <span>🔮 Guía de Hoy</span>
          </button>
        }
      />

      {/* ── 2. BARRA COMPACTA PARA CREAR PUBLICACIÓN (SIN SATURAR LA PANTALLA) ── */}
      <div className="glass-panel p-2.5 sm:p-3 rounded-2xl border border-white/10 bg-[#080c1c]/90 flex items-center gap-2.5 shadow-md">
        <img
          src={resolveAstralImage({ ...profile, image: profile?.user_image || currentUser?.image, name: currentUser?.name }, 'avatar')}
          alt="Tú"
          className="w-9 h-9 rounded-full object-cover border border-cyan-400/50 shrink-0"
        />
        <button
          type="button"
          onClick={() => openNewComposer('text')}
          className="flex-1 text-left px-3.5 py-2 rounded-xl bg-black/50 hover:bg-black/70 border border-white/10 hover:border-cyan-500/35 text-xs text-gray-400 hover:text-gray-200 transition cursor-pointer truncate"
        >
          ¿Qué quieres compartir hoy?
        </button>
        <button
          type="button"
          onClick={() => openNewComposer('photo')}
          className="p-2 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-400/30 text-purple-300 transition cursor-pointer shrink-0"
          title="Subir foto"
        >
          <ImageIcon size={16} />
        </button>
        <button
          type="button"
          onClick={() => openNewComposer('poll')}
          className="p-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-cyan-300 transition cursor-pointer shrink-0"
          title="Crear encuesta"
        >
          <BarChart2 size={16} />
        </button>
      </div>

      {/* ── 3. PESTAÑAS DE NAVEGACIÓN CLARAS + BOTÓN DE FILTRO OPCIONAL ── */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-black/50 border border-white/10 overflow-x-auto no-scrollbar flex-1">
          {[
            { id: 'para_ti', label: 'Para Ti' },
            { id: 'afines', label: 'Afines ✨' },
            { id: 'guardados', label: `Guardados${savedPostIds.length > 0 ? ` (${savedPostIds.length})` : ''}` },
            { id: 'mios', label: 'Mis Posts' }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveFeedTab(tab.id);
                setAuthorFilterUser(null);
              }}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition cursor-pointer flex-1 text-center ${
                activeFeedTab === tab.id && !authorFilterUser
                  ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40 shadow-sm'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowSearch(prev => !prev)}
            className={`p-2 rounded-xl border transition cursor-pointer ${
              showSearch || searchQuery.trim()
                ? 'bg-cyan-500/25 border-cyan-400/50 text-cyan-200'
                : 'bg-black/50 border-white/10 text-gray-400 hover:text-white'
            }`}
            title="Buscar en el muro"
          >
            <Search size={14} />
          </button>

          <button
            type="button"
            onClick={() => setShowFiltersDrawer(prev => !prev)}
            className={`relative p-2 rounded-xl border transition cursor-pointer ${
              showFiltersDrawer || activeFiltersCount > 0
                ? 'bg-purple-500/25 border-purple-400/50 text-purple-200'
                : 'bg-black/50 border-white/10 text-gray-400 hover:text-white'
            }`}
            title="Filtrar por tema o elemento"
          >
            <Filter size={14} />
            {activeFiltersCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-cyan-400 text-black text-[9px] font-black flex items-center justify-center">
                {activeFiltersCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => fetchFeed(true)}
            disabled={refreshing}
            className="p-2 rounded-xl bg-black/50 border border-white/10 text-gray-400 hover:text-cyan-300 transition cursor-pointer"
            title="Actualizar muro"
          >
            <RotateCcw size={14} className={refreshing ? 'animate-spin text-cyan-400' : ''} />
          </button>
        </div>
      </div>

      {/* Cajón colapsable de filtros (solo visible cuando el usuario lo pide) */}
      {showFiltersDrawer && (
        <div className="glass-panel p-3 rounded-2xl border border-purple-500/30 bg-[#0b0f22]/95 space-y-2.5 animate-fadeIn">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-gray-300">Filtrar publicaciones</span>
            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedVibe('Todos');
                  setSelectedElement('Todos');
                }}
                className="text-[10px] text-cyan-300 hover:underline cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {['Todos', ...TOPIC_TAGS].map(tag => (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedVibe(tag)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-semibold whitespace-nowrap border transition cursor-pointer ${
                  selectedVibe === tag
                    ? 'bg-cyan-500 text-black border-cyan-400 font-bold'
                    : 'bg-black/40 border-white/10 text-gray-400 hover:text-white'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {ELEMENT_FILTERS.map(elem => (
              <button
                key={elem.id}
                type="button"
                onClick={() => setSelectedElement(elem.id)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-semibold whitespace-nowrap border transition cursor-pointer ${
                  selectedElement === elem.id
                    ? 'bg-purple-500/35 text-white border-purple-400 font-bold'
                    : 'bg-black/40 border-white/10 text-gray-400 hover:text-white'
                }`}
              >
                {elem.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Banner si se está filtrando por un usuario específico */}
      {authorFilterUser && (
        <div className="px-3.5 py-2 rounded-2xl bg-cyan-950/50 border border-cyan-400/35 flex items-center justify-between text-xs text-cyan-200 animate-fadeIn">
          <span>Publicaciones de <strong>{authorFilterUser.name}</strong></span>
          <button
            type="button"
            onClick={() => setAuthorFilterUser(null)}
            className="text-[11px] font-bold text-white hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
          >
            Ver todo <X size={13} />
          </button>
        </div>
      )}

      {/* ── 4. FLUJO DE PUBLICACIONES LIMPIO Y LEGIBLE ── */}
      {(showSearch || searchQuery.trim()) && (
        <div className="flex items-center gap-2 rounded-2xl border border-cyan-400/30 bg-[#080d1e]/90 px-3 py-2 animate-fadeIn">
          <Search size={14} className="text-cyan-400 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por texto, autor o signo..."
            className="flex-1 bg-transparent text-xs text-white placeholder:text-gray-500 outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-gray-400 hover:text-white p-1"
              aria-label="Limpiar búsqueda"
            >
              <X size={14} />
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className="space-y-3.5">
          <FeedPostSkeleton />
          <FeedPostSkeleton />
          <FeedPostSkeleton />
        </div>
      ) : visiblePosts.length === 0 ? (
        <div className="glass-panel p-8 text-center rounded-3xl border border-white/10 space-y-3 bg-[#080b18]/75">
          <Sparkles size={26} className="mx-auto text-cyan-400/70" />
          <p className="text-gray-200 text-xs font-semibold">
            {activeFeedTab === 'guardados'
              ? 'Aún no tienes publicaciones guardadas.'
              : activeFeedTab === 'mios'
                ? 'Todavía no has publicado en el muro.'
                : 'No hay publicaciones con estos criterios todavía.'}
          </p>
          <button
            type="button"
            onClick={() => {
              if (activeFiltersCount > 0 || authorFilterUser || activeFeedTab === 'guardados') {
                setSelectedVibe('Todos');
                setSelectedElement('Todos');
                setAuthorFilterUser(null);
                setActiveFeedTab('para_ti');
              } else {
                openNewComposer('text');
              }
            }}
            className="px-4 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-xs font-bold transition cursor-pointer"
          >
            {activeFiltersCount > 0 || authorFilterUser || activeFeedTab === 'guardados'
              ? 'Ver todo el muro'
              : 'Crear primera publicación'}
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {visiblePosts.map(post => {
            const isCommentsOpen = openCommentsPostId === post.id;
            const commentsList = postCommentsMap[post.id] || post.comments || [];
            const userReactions = post.userReactions || [];
            const userIsAuthor = isMyPost(post);
            const isSaved = savedPostIds.includes(post.id);

            // Reacciones activas (> 0) para no llenar la tarjeta con ceros
            const activeReactionItems = REACTION_CATALOG
              .map(item => ({
                ...item,
                count: Number(post.reactions?.[item.type] || 0),
                isMine: userReactions.includes(item.type)
              }))
              .filter(item => item.count > 0 || item.isMine);

            const totalReactions = Object.values(post.reactions || {}).reduce((s, n) => s + Number(n || 0), 0);
            const myPrimaryReaction = REACTION_CATALOG.find(r => userReactions.includes(r.type)) || null;

            // Encuesta
            const poll = post.poll;
            const localVote = localPollVotes[post.id];
            const hasServerVote = poll?.voters && (
              poll.voters[myUserId] ||
              (currentUser?.id && poll.voters[currentUser.id])
            );
            const myVotedOptionId = hasServerVote || localVote || null;
            const effectiveOptions = (poll?.options || []).map(opt => {
              let votes = opt.votes || 0;
              if (localVote === opt.id && !hasServerVote) votes += 1;
              return { ...opt, votes };
            });
            const totalPollVotes = effectiveOptions.reduce((acc, opt) => acc + (opt.votes || 0), 0);

            // Texto largo truncado suavemente
            const rawText = post.content || '';
            const isLongText = rawText.length > 280;
            const isExpanded = Boolean(expandedTextIds[post.id]);
            const displayedText = isLongText && !isExpanded ? rawText.slice(0, 280) + '…' : rawText;

            return (
              <article
                key={post.id}
                className="glass-panel p-4 rounded-3xl border border-white/10 hover:border-white/20 transition space-y-3 bg-[#080c1b]/90 shadow-lg"
              >
                {/* Cabecera del Post */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleInspectUser(post.user_id)}
                    className="flex items-center gap-2.5 min-w-0 text-left group cursor-pointer"
                  >
                    <img
                      src={resolveAstralImage(post, 'avatar')}
                      alt={post.author_name}
                      loading="lazy"
                      decoding="async"
                      className="w-10 h-10 rounded-full object-cover border border-cyan-400/45 shrink-0 group-hover:border-cyan-300 transition"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h4 className="text-xs sm:text-sm font-bold text-white group-hover:text-cyan-300 transition truncate">
                          {post.author_name}
                        </h4>
                        {post.author_verified && (
                          <ShieldCheck size={13} className="text-cyan-400 shrink-0" />
                        )}
                        {post.author_sign && (
                          <ZodiacBadge sign={post.author_sign} size="xs" />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-gray-400 mt-0.5">
                        <span>{formatTimeAgo(post.created_at)}</span>
                        {post.vibe_tag && (
                          <>
                            <span>•</span>
                            <span className="text-cyan-300/90 font-medium truncate">
                              {post.vibe_tag}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMenuPost(post)}
                    className="p-1.5 rounded-xl text-gray-400 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
                    title="Opciones"
                  >
                    <MoreHorizontal size={17} />
                  </button>
                </div>

                {/* Canción opcional */}
                {post.music_track?.title && (
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-950/45 border border-purple-500/30 text-[11px] max-w-full">
                    <Disc size={13} className="text-pink-400 animate-spin shrink-0" style={{ animationDuration: '5s' }} />
                    <span className="font-semibold text-white truncate">{post.music_track.title}</span>
                    {post.music_track.artist && (
                      <span className="text-gray-400 truncate">• {post.music_track.artist}</span>
                    )}
                  </div>
                )}

                {/* Texto de la publicación */}
                {displayedText && (
                  <div className="text-xs sm:text-[13px] text-gray-100 leading-relaxed whitespace-pre-wrap">
                    {displayedText}
                    {isLongText && (
                      <button
                        type="button"
                        onClick={() => setExpandedTextIds(prev => ({ ...prev, [post.id]: !isExpanded }))}
                        className="ml-1.5 text-cyan-300 hover:underline font-semibold text-xs cursor-pointer"
                      >
                        {isExpanded ? 'Ver menos' : 'Ver más'}
                      </button>
                    )}
                  </div>
                )}

                {/* Encuesta Interactiva */}
                {poll && (
                  <div className="p-3 rounded-2xl bg-black/55 border border-cyan-500/25 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                        <BarChart2 size={13} className="text-cyan-400 shrink-0" />
                        <span>{poll.question}</span>
                      </h5>
                      <span className="text-[10px] text-gray-400 shrink-0">
                        {totalPollVotes} {totalPollVotes === 1 ? 'voto' : 'votos'}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {effectiveOptions.map(opt => {
                        const votes = opt.votes || 0;
                        const percentage = totalPollVotes > 0 ? Math.round((votes / totalPollVotes) * 100) : 0;
                        const isSelected = myVotedOptionId === opt.id;

                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleVotePoll(post.id, opt.id)}
                            className={`w-full text-left relative overflow-hidden rounded-xl border p-2.5 transition cursor-pointer ${
                              isSelected
                                ? 'border-cyan-400 bg-cyan-950/30'
                                : 'border-white/10 bg-black/40 hover:border-white/25'
                            }`}
                          >
                            {totalPollVotes > 0 && (
                              <div
                                className={`absolute inset-y-0 left-0 transition-all duration-500 pointer-events-none ${
                                  isSelected ? 'bg-cyan-500/25' : 'bg-white/5'
                                }`}
                                style={{ width: `${percentage}%` }}
                              />
                            )}
                            <div className="relative z-10 flex items-center justify-between gap-2">
                              <span className="text-xs text-gray-100 font-medium flex items-center gap-1.5">
                                {isSelected && <Check size={13} className="text-cyan-300 shrink-0" />}
                                <span>{opt.text}</span>
                              </span>
                              <span className="text-[11px] font-bold text-cyan-300">
                                {percentage}%
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Foto adjunta */}
                {post.media_url && (
                  <div
                    onClick={() => setActiveLightboxPost(post)}
                    className="relative rounded-2xl overflow-hidden border border-white/10 max-h-[390px] bg-black/60 group cursor-pointer"
                  >
                    <img
                      src={post.media_url}
                      alt="Foto de publicación"
                      className="w-full h-full object-cover max-h-[390px] group-hover:opacity-95 transition"
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                )}

                {/* ── BARRA INFERIOR DE INTERACCIÓN LIMPIA ── */}
                <div className="pt-2 border-t border-white/5 flex items-center justify-between gap-2 relative">
                  {/* Picker flotante de reacciones rápidas */}
                  {reactionPickerPostId === post.id && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute bottom-11 left-0 z-20 flex flex-wrap max-w-[calc(100vw-3rem)] items-center gap-1 p-1.5 rounded-2xl bg-[#0c1228]/95 border border-cyan-400/40 shadow-2xl animate-fadeIn"
                    >
                      {REACTION_CATALOG.map(r => {
                        const active = userReactions.includes(r.type);
                        return (
                          <button
                            key={r.type}
                            type="button"
                            onClick={() => handleReaction(post.id, r.type)}
                            className={`px-2.5 py-1.5 rounded-xl text-xs flex items-center gap-1 transition cursor-pointer ${
                              active ? 'bg-white/15 font-bold text-white' : 'hover:bg-white/10 text-gray-200'
                            }`}
                          >
                            <span>{r.emoji}</span>
                            <span className="text-[10px] hidden sm:inline">{r.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {/* Botón principal Me gusta / Reacción */}
                    <button
                      type="button"
                      onClick={() => handleReaction(post.id, myPrimaryReaction ? myPrimaryReaction.type : 'love')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition cursor-pointer ${
                        myPrimaryReaction
                          ? myPrimaryReaction.activeClass
                          : 'bg-white/[0.04] hover:bg-white/10 border-white/10 text-gray-300 hover:text-white'
                      }`}
                    >
                      {myPrimaryReaction ? (
                        <span>{myPrimaryReaction.emoji}</span>
                      ) : (
                        <Heart size={14} className="text-gray-300" />
                      )}
                      <span>{totalReactions > 0 ? totalReactions : 'Me gusta'}</span>
                    </button>

                    {/* Botón para elegir otro emoji de reacción */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setReactionPickerPostId(prev => (prev === post.id ? null : post.id));
                      }}
                      className="p-1.5 rounded-xl bg-white/[0.03] hover:bg-white/10 border border-white/10 text-gray-400 hover:text-cyan-300 transition cursor-pointer"
                      title="Más reacciones"
                    >
                      <Smile size={14} />
                    </button>

                    {/* Chips de otras reacciones activas si existen varias */}
                    {activeReactionItems.length > 1 && (
                      <div className="flex items-center gap-1 px-2 py-1 rounded-xl bg-black/40 border border-white/5 text-[11px] text-gray-300">
                        {activeReactionItems.map(r => (
                          <span key={r.type} title={`${r.label}: ${r.count}`}>{r.emoji}</span>
                        ))}
                      </div>
                    )}

                    {/* Botón Comentarios */}
                    <button
                      type="button"
                      onClick={() => toggleComments(post.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition cursor-pointer ${
                        isCommentsOpen
                          ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200'
                          : 'bg-white/[0.04] hover:bg-white/10 border-white/10 text-gray-300 hover:text-white'
                      }`}
                    >
                      <MessageCircle size={14} />
                      <span>{post.commentsCount > 0 ? post.commentsCount : 'Comentar'}</span>
                    </button>
                  </div>

                  {/* Derecha: Guardar y Compartir */}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => toggleSavePost(post.id)}
                      className={`p-1.5 rounded-xl transition cursor-pointer ${
                        isSaved
                          ? 'text-amber-300 bg-amber-500/15'
                          : 'text-gray-400 hover:text-white hover:bg-white/10'
                      }`}
                      title={isSaved ? 'Quitar de guardados' : 'Guardar publicación'}
                    >
                      <Bookmark size={15} className={isSaved ? 'fill-amber-300' : ''} />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSharePost(post)}
                      className="p-1.5 rounded-xl text-gray-400 hover:text-cyan-300 hover:bg-white/10 transition cursor-pointer"
                      title="Compartir"
                    >
                      <Share2 size={15} />
                    </button>
                  </div>
                </div>

                {/* ── SECCIÓN DE COMENTARIOS EXPANDIBLE ── */}
                {isCommentsOpen && (
                  <div className="pt-3 border-t border-white/10 space-y-2.5 animate-fadeIn">
                    <div className="space-y-2 max-h-60 overflow-y-auto no-scrollbar">
                      {loadingCommentsPostId === post.id ? (
                        <div className="py-3 text-center text-xs text-gray-400 flex items-center justify-center gap-1.5">
                          <Loader2 size={13} className="animate-spin text-cyan-400" />
                          <span>Cargando comentarios...</span>
                        </div>
                      ) : commentsList.length === 0 ? (
                        <p className="text-[11px] text-gray-400 text-center py-2">
                          Aún no hay comentarios. ¡Escribe el primero!
                        </p>
                      ) : (
                        commentsList.map(comment => {
                          const canDeleteComment = Boolean(
                            comment.can_delete ||
                            userIsAuthor ||
                            (myUserId && comment.user_id === myUserId)
                          );
                          return (
                            <div
                              key={comment.id}
                              className="p-2.5 rounded-2xl bg-black/45 border border-white/5 flex items-start gap-2.5 group"
                            >
                              <img
                                src={resolveAstralImage(comment, 'avatar')}
                                alt={comment.author_name}
                                onClick={() => handleInspectUser(comment.user_id)}
                                className="w-7 h-7 rounded-full object-cover shrink-0 mt-0.5 border border-white/15 cursor-pointer"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleInspectUser(comment.user_id)}
                                    className="text-[11px] font-bold text-white hover:text-cyan-300 flex items-center gap-1 truncate cursor-pointer"
                                  >
                                    <span className="truncate">{comment.author_name}</span>
                                    {comment.author_sign && (
                                      <span className="text-[9px] text-cyan-400 font-normal shrink-0">
                                        • {comment.author_sign}
                                      </span>
                                    )}
                                  </button>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <span className="text-[9px] text-gray-500">
                                      {formatTimeAgo(comment.created_at)}
                                    </span>
                                    {canDeleteComment && (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteComment(post.id, comment.id)}
                                        className="text-gray-500 hover:text-rose-400 transition cursor-pointer"
                                        title="Eliminar comentario"
                                      >
                                        <Trash2 size={11} />
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <p className="text-xs text-gray-200 mt-0.5 leading-snug break-words">
                                  {comment.content}
                                </p>
                                <div className="mt-1.5 flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleCommentLike(post.id, comment.id)}
                                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold transition cursor-pointer ${
                                      comment.liked_by_me
                                        ? 'bg-pink-500/20 text-pink-300 border border-pink-400/40'
                                        : 'text-gray-400 hover:text-pink-300 hover:bg-white/5 border border-transparent'
                                    }`}
                                  >
                                    <Heart size={10} className={comment.liked_by_me ? 'fill-pink-400 text-pink-400' : ''} />
                                    <span>{comment.likesCount > 0 ? comment.likesCount : 'Me gusta'}</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <form onSubmit={(e) => handleSendComment(post.id, e)} className="flex items-center gap-2 pt-0.5">
                      <input
                        type="text"
                        value={commentInputs[post.id] || ''}
                        onChange={(e) => setCommentInputs(prev => ({ ...prev, [post.id]: e.target.value }))}
                        placeholder="Escribe un comentario..."
                        className="flex-1 bg-black/60 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder:text-gray-500 outline-none focus:border-cyan-400"
                      />
                      <button
                        type="submit"
                        disabled={!(commentInputs[post.id] || '').trim()}
                        className="p-2 rounded-xl bg-cyan-500 text-black hover:bg-cyan-400 disabled:opacity-30 transition font-bold cursor-pointer shrink-0"
                        title="Comentar"
                      >
                        <Send size={13} />
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
          {hasMorePosts && activeFeedTab === 'para_ti' && !searchQuery.trim() && (
            <div ref={loadMoreRef} className="pt-1 pb-2 flex justify-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={loadMorePosts}
                className="px-5 py-2.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-cyan-200 flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                {loadingMore ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Cargando...</span>
                  </>
                ) : (
                  <span>Cargar más publicaciones</span>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ======================================================================= */}
      {/* MODALES FLOTANTES SIEMPRE CENTRADOS EN LA PANTALLA DEL USUARIO          */}
      {/* ======================================================================= */}

      {/* 1. MODAL PARA CREAR O EDITAR PUBLICACIÓN */}
      <AstralPortalModal
        isOpen={isComposerOpen}
        onClose={() => {
          if (!publishing) {
            setIsComposerOpen(false);
            resetComposer();
          }
        }}
        maxWidth="max-w-md"
        className="bg-[#0b1022] border border-cyan-500/35 p-4 sm:p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-bold text-white">
            {editingPost ? 'Editar Publicación' : 'Crear Publicación'}
          </h3>
          <button
            type="button"
            onClick={() => {
              setIsComposerOpen(false);
              resetComposer();
            }}
            className="p-1.5 rounded-xl text-gray-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handlePublishOrUpdate} className="space-y-3.5">
          <textarea
            rows={4}
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Comparte una idea, foto, pregunta o momento con la comunidad..."
            className="w-full bg-black/50 border border-white/15 rounded-2xl p-3 text-xs sm:text-sm text-white placeholder:text-gray-500 focus:border-cyan-400 outline-none resize-none leading-relaxed"
          />

          {/* Preview de foto si se seleccionó */}
          {!editingPost && selectedPhotoPreview && (
            <div className="relative rounded-2xl overflow-hidden border border-cyan-500/40 bg-black">
              <img
                src={selectedPhotoPreview}
                alt="Vista previa"
                className="w-full max-h-52 object-cover"
              />
              <button
                type="button"
                onClick={() => {
                  setSelectedPhotoFile(null);
                  setSelectedPhotoPreview(null);
                }}
                className="absolute top-2 right-2 p-1.5 rounded-full bg-black/75 hover:bg-rose-600 text-white transition cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Encuesta opcional */}
          {!editingPost && showPollCreator && (
            <div className="p-3 rounded-2xl bg-black/55 border border-cyan-500/30 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-cyan-300 flex items-center gap-1">
                  <BarChart2 size={13} /> Encuesta
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowPollCreator(false);
                    setPollQuestion('');
                    setPollOptions(['', '']);
                  }}
                  className="text-gray-400 hover:text-rose-400 cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>

              <input
                type="text"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="Escribe la pregunta..."
                className="w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder:text-gray-500 outline-none focus:border-cyan-400"
              />

              <div className="space-y-1.5">
                {pollOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => {
                        const next = [...pollOptions];
                        next[idx] = e.target.value;
                        setPollOptions(next);
                      }}
                      placeholder={`Opción ${idx + 1}`}
                      className="flex-1 bg-black/50 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-gray-500 outline-none focus:border-cyan-400"
                    />
                    {pollOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setPollOptions(pollOptions.filter((_, i) => i !== idx))}
                        className="p-1 text-gray-400 hover:text-rose-400 cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {pollOptions.length < 4 && (
                <button
                  type="button"
                  onClick={() => setPollOptions([...pollOptions, ''])}
                  className="text-[11px] text-cyan-300 font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={12} /> Añadir opción
                </button>
              )}
            </div>
          )}

          {/* Canción opcional */}
          {!editingPost && showMusicInput && (
            <div className="p-3 rounded-2xl bg-black/55 border border-purple-500/30 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-purple-300 flex items-center gap-1">
                  <Music size={13} /> Canción que estás escuchando
                </span>
                <button
                  type="button"
                  onClick={() => setShowMusicInput(false)}
                  className="text-gray-400 hover:text-rose-400 cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={musicTitle}
                  onChange={(e) => setMusicTitle(e.target.value)}
                  placeholder="Canción"
                  className="bg-black/50 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-gray-500 outline-none focus:border-purple-400"
                />
                <input
                  type="text"
                  value={musicArtist}
                  onChange={(e) => setMusicArtist(e.target.value)}
                  placeholder="Artista"
                  className="bg-black/50 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-gray-500 outline-none focus:border-purple-400"
                />
              </div>
            </div>
          )}

          {/* Selección simple de tema */}
          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1.5">
              Tema
            </span>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {TOPIC_TAGS.map(tag => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setNewVibeTag(tag)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-semibold whitespace-nowrap border transition cursor-pointer ${
                    newVibeTag === tag
                      ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 font-bold'
                      : 'bg-black/40 border-white/10 text-gray-400 hover:text-white'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {/* Herramientas de adjuntos (solo al crear nuevo post) */}
          {!editingPost && (
            <div className="flex items-center gap-1.5 pt-1 border-t border-white/10 flex-wrap">
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-gray-200 flex items-center gap-1 cursor-pointer"
              >
                <ImageIcon size={13} className="text-purple-400" /> Galería
              </button>
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-gray-200 flex items-center gap-1 cursor-pointer"
              >
                <Camera size={13} className="text-cyan-400" /> Cámara
              </button>
              <button
                type="button"
                onClick={() => setShowPollCreator(prev => !prev)}
                className={`px-2.5 py-1.5 rounded-xl border text-[11px] flex items-center gap-1 cursor-pointer ${
                  showPollCreator
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-gray-200'
                }`}
              >
                <BarChart2 size={13} className="text-cyan-400" /> Encuesta
              </button>
              <button
                type="button"
                onClick={() => setShowMusicInput(prev => !prev)}
                className={`px-2.5 py-1.5 rounded-xl border text-[11px] flex items-center gap-1 cursor-pointer ${
                  showMusicInput
                    ? 'bg-purple-500/20 border-purple-400 text-purple-200'
                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-gray-200'
                }`}
              >
                <Music size={13} className="text-pink-400" /> Música
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={
              publishing ||
              isProcessingPhoto ||
              (!editingPost && !newContent.trim() && !selectedPhotoFile && (!showPollCreator || !pollQuestion.trim()))
            }
            className="w-full py-3 rounded-2xl font-bold text-xs uppercase tracking-wider bg-gradient-to-r from-cyan-500 via-purple-500 to-pink-500 hover:opacity-95 disabled:opacity-40 text-white flex items-center justify-center gap-2 shadow-lg transition cursor-pointer"
          >
            {publishing ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                <span>{publishStatusText || 'Guardando...'}</span>
              </>
            ) : (
              <>
                <Send size={14} />
                <span>{editingPost ? 'Guardar Cambios' : 'Publicar en el Muro'}</span>
              </>
            )}
          </button>
        </form>
      </AstralPortalModal>

      {/* 2. MENÚ DE OPCIONES DE UNA PUBLICACIÓN (•••) */}
      <AstralPortalModal
        isOpen={Boolean(menuPost)}
        onClose={() => setMenuPost(null)}
        maxWidth="max-w-xs"
        className="bg-[#0b1022] border border-white/15 p-4 space-y-2 shadow-2xl"
      >
        {menuPost && (
          <>
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <span className="text-xs font-bold text-white truncate">
                Publicación de {menuPost.author_name}
              </span>
              <button
                type="button"
                onClick={() => setMenuPost(null)}
                className="p-1 rounded-full text-gray-400 hover:text-white cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            {isMyPost(menuPost) ? (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const target = menuPost;
                    setMenuPost(null);
                    openEditComposer(target);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-white flex items-center gap-2.5 cursor-pointer"
                >
                  <Edit3 size={14} className="text-cyan-400" />
                  <span>Editar texto o tema</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleSavePost(menuPost.id);
                    setMenuPost(null);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-white flex items-center gap-2.5 cursor-pointer"
                >
                  <Bookmark size={14} className="text-amber-300" />
                  <span>{savedPostIds.includes(menuPost.id) ? 'Quitar de guardados' : 'Guardar publicación'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = menuPost;
                    setMenuPost(null);
                    setPostToDelete(target);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-rose-950/40 hover:bg-rose-900/50 text-xs text-rose-300 font-semibold flex items-center gap-2.5 cursor-pointer"
                >
                  <Trash2 size={14} className="text-rose-400" />
                  <span>Eliminar publicación</span>
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const uid = menuPost.user_id;
                    setMenuPost(null);
                    handleInspectUser(uid);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-white flex items-center gap-2.5 cursor-pointer"
                >
                  <User size={14} className="text-cyan-400" />
                  <span>Ver perfil y compatibilidad</span>
                </button>

                {onNavigateToUser && (
                  <button
                    type="button"
                    onClick={() => {
                      const uid = menuPost.user_id;
                      setMenuPost(null);
                      onNavigateToUser(uid);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-white flex items-center gap-2.5 cursor-pointer"
                  >
                    <MessageCircle size={14} className="text-purple-300" />
                    <span>Enviar mensaje directo</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setAuthorFilterUser({ id: menuPost.user_id, name: menuPost.author_name });
                    setMenuPost(null);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-white flex items-center gap-2.5 cursor-pointer"
                >
                  <Compass size={14} className="text-emerald-300" />
                  <span>Ver más de {menuPost.author_name?.split(' ')[0]}</span>
                </button>

                <button
                  type="button"
                  onClick={() => hidePost(menuPost.id)}
                  className="w-full px-3 py-2.5 rounded-xl bg-rose-950/30 hover:bg-rose-900/40 text-xs text-rose-200 flex items-center gap-2.5 cursor-pointer"
                >
                  <EyeOff size={14} className="text-rose-400" />
                  <span>Ocultar esta publicación</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = menuPost;
                    setMenuPost(null);
                    setReportTarget({
                      targetType: 'post',
                      targetId: target.id,
                      targetUserId: target.user_id,
                      targetLabel: `Publicación de ${target.author_name || 'Sintonizador'}`
                    });
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-rose-950/50 hover:bg-rose-900/60 text-xs text-rose-300 font-semibold flex items-center gap-2.5 cursor-pointer"
                >
                  <Flag size={14} className="text-rose-400" />
                  <span>Reportar publicación</span>
                </button>
              </div>
            )}
          </>
        )}
      </AstralPortalModal>

      {/* 3. FICHA DE PERFIL Y COMPATIBILIDAD AL TOCAR UN USUARIO EN EL MURO O HISTORIAS */}
      <AstralPortalModal
        isOpen={Boolean(inspectedUser)}
        onClose={() => setInspectedUser(null)}
        maxWidth="max-w-md"
        className="bg-gradient-to-b from-[#0b1124] via-[#070a16] to-[#04050a] border border-cyan-500/35 p-0 overflow-hidden shadow-2xl"
      >
        {inspectedUser && (
          <div>
            <div className="relative w-full h-72 bg-black overflow-hidden">
              <img
                src={inspectedSlides[inspectedPhotoIdx % inspectedSlides.length]}
                alt={inspectedUser.name}
                className="w-full h-full object-cover object-[center_20%]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#070a16] via-transparent to-black/40 pointer-events-none" />

              {inspectedSlides.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setInspectedPhotoIdx(prev => (prev - 1 + inspectedSlides.length) % inspectedSlides.length)}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/55 text-white hover:bg-black/80 cursor-pointer"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectedPhotoIdx(prev => (prev + 1) % inspectedSlides.length)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/55 text-white hover:bg-black/80 cursor-pointer"
                  >
                    <ChevronRight size={18} />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setInspectedUser(null)}
                className="absolute top-3 right-3 p-2 rounded-full bg-black/60 hover:bg-black/85 text-white cursor-pointer"
              >
                <X size={18} />
              </button>

              <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-xl font-extrabold text-white">
                      {inspectedUser.name}{inspectedUser.age ? `, ${inspectedUser.age}` : ''}
                    </h3>
                    {inspectedUser.is_verified && (
                      <ShieldCheck size={16} className="text-cyan-400 shrink-0" />
                    )}
                  </div>
                  {inspectedUser.location && (
                    <p className="text-xs text-gray-300 flex items-center gap-1 mt-0.5">
                      <MapPin size={12} className="text-cyan-400 shrink-0" />
                      <span>{inspectedUser.location}</span>
                    </p>
                  )}
                </div>

                {inspectedUser.affinity && (
                  <button
                    type="button"
                    onClick={() => setShowSynastryForInspected(true)}
                    className="px-2.5 py-1 rounded-full bg-cyan-500/25 hover:bg-cyan-500/35 border border-cyan-400/50 text-cyan-200 font-extrabold text-xs backdrop-blur-md shrink-0 cursor-pointer"
                  >
                    ✨ {inspectedUser.affinity} Afín
                  </button>
                )}
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-3.5">
              {loadingInspectedUser ? (
                <div className="py-4 text-center text-xs text-gray-400 flex items-center justify-center gap-2">
                  <Loader2 size={14} className="animate-spin text-cyan-400" />
                  <span>Cargando detalles del perfil...</span>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {inspectedUser.sign && <ZodiacBadge sign={inspectedUser.sign} size="sm" />}
                    {inspectedUser.element && (
                      <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] text-cyan-200 font-semibold">
                        Elemento {inspectedUser.element}
                      </span>
                    )}
                    {inspectedUser.intent && (
                      <span className="px-2.5 py-1 rounded-full bg-pink-500/15 border border-pink-400/30 text-[11px] text-pink-200 font-semibold">
                        {inspectedUser.intent}
                      </span>
                    )}
                  </div>

                  {inspectedUser.bio && (
                    <p className="text-xs text-gray-200 leading-relaxed whitespace-pre-wrap">
                      {inspectedUser.bio}
                    </p>
                  )}

                  {Array.isArray(inspectedUser.interests) && inspectedUser.interests.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {inspectedUser.interests.slice(0, 8).map((tag, i) => {
                        const shared = myInterestsSet.has(String(tag).toLowerCase());
                        return (
                          <span
                            key={i}
                            className={`px-2.5 py-0.5 rounded-full text-[11px] border ${
                              shared
                                ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200 font-bold'
                                : 'bg-white/5 border-white/10 text-gray-300'
                            }`}
                          >
                            {shared ? `✨ ${tag}` : tag}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              <div className="pt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSendLikeToInspected}
                  disabled={likeFeedbackState === 'sending' || likeFeedbackState === 'liked' || likeFeedbackState === 'matched'}
                  className="flex-1 py-2.5 rounded-2xl bg-gradient-to-r from-pink-500 via-purple-500 to-cyan-500 hover:opacity-95 disabled:opacity-70 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg transition cursor-pointer"
                >
                  <Heart size={14} className="fill-current" />
                  <span>
                    {likeFeedbackState === 'matched'
                      ? '¡Es un Match!'
                      : likeFeedbackState === 'liked'
                        ? 'Like Enviado'
                        : 'Enviar Like'}
                  </span>
                </button>

                {onNavigateToUser && (
                  <button
                    type="button"
                    onClick={() => {
                      const uid = inspectedUser.id;
                      setInspectedUser(null);
                      onNavigateToUser(uid);
                    }}
                    className="flex-1 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <MessageCircle size={14} className="text-cyan-300" />
                    <span>Enviar Mensaje</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </AstralPortalModal>

      {/* Sinastría desde la ficha de perfil del Muro */}
      <AstralSynastryModal
        isOpen={showSynastryForInspected && Boolean(inspectedUser)}
        onClose={() => setShowSynastryForInspected(false)}
        profileA={profile}
        candidate={inspectedUser}
        onLike={() => handleSendLikeToInspected()}
        onIcebreaker={() => {
          if (inspectedUser?.id && onNavigateToUser) {
            const uid = inspectedUser.id;
            setShowSynastryForInspected(false);
            setInspectedUser(null);
            onNavigateToUser(uid);
          }
        }}
      />

      {/* 4. MODAL DE GUÍA ASTRAL Y CARTA DEL DÍA */}
      <AstralPortalModal
        isOpen={showDailyGuideModal}
        onClose={() => setShowDailyGuideModal(false)}
        maxWidth="max-w-lg"
        className="bg-transparent border-0 p-0 shadow-none"
      >
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowDailyGuideModal(false)}
            className="absolute top-3 right-3 z-20 p-2 rounded-full bg-black/60 hover:bg-black text-white cursor-pointer"
          >
            <X size={17} />
          </button>
          <DailyCosmicCapsule
            profile={profile}
            currentUser={currentUser}
            onShareToFeed={(text) => {
              setShowDailyGuideModal(false);
              resetComposer();
              setNewContent(text);
              setNewVibeTag('🔮 Astrología');
              setIsComposerOpen(true);
            }}
          />
        </div>
      </AstralPortalModal>

      {/* 5. LIGHTBOX DE IMAGEN A PANTALLA COMPLETA */}
      {activeLightboxPost && (
        <ViewportPortal>
          <div
            onClick={() => setActiveLightboxPost(null)}
            className="safe-modal fixed inset-0 w-screen h-[100dvh] z-[99999] bg-black/95 backdrop-blur-xl flex flex-col justify-between animate-fadeIn"
          >
            <div className="flex items-center justify-between z-10" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center gap-2.5">
                <img
                  src={resolveAstralImage(activeLightboxPost, 'avatar')}
                  alt={activeLightboxPost.author_name}
                  className="w-9 h-9 rounded-full object-cover border border-cyan-400/50"
                />
                <div>
                  <h3 className="text-sm font-bold text-white">{activeLightboxPost.author_name}</h3>
                  <p className="text-[10px] text-gray-400">{formatTimeAgo(activeLightboxPost.created_at)}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveLightboxPost(null)}
                aria-label="Cerrar imagen"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full bg-white/15 hover:bg-white/25 border border-white/15 text-white cursor-pointer"
              >
                <X size={19} />
              </button>
            </div>

            <div className="flex-1 flex items-center justify-center p-2 min-h-0" onClick={(e) => e.stopPropagation()}>
              <img
                src={activeLightboxPost.media_url}
                alt="Foto ampliada"
                className="max-h-[76dvh] max-w-full object-contain rounded-2xl border border-white/10 shadow-2xl"
              />
            </div>

            <div className="max-w-xl mx-auto w-full text-center z-10" onClick={(e) => e.stopPropagation()}>
              {activeLightboxPost.content && (
                <p className="text-xs sm:text-sm text-gray-200 bg-black/65 px-4 py-2.5 rounded-2xl border border-white/10">
                  {activeLightboxPost.content}
                </p>
              )}
            </div>
          </div>
        </ViewportPortal>
      )}

      {/* 6. CONFIRMACIÓN DE ELIMINACIÓN DE PUBLICACIÓN */}
      <AstralPortalModal
        isOpen={Boolean(postToDelete)}
        onClose={() => setPostToDelete(null)}
        maxWidth="max-w-sm"
        className="bg-[#0c0f20] border border-rose-500/30 p-5 text-center space-y-4 shadow-2xl"
      >
        <div className="w-11 h-11 rounded-full bg-rose-500/15 border border-rose-500/40 flex items-center justify-center mx-auto text-rose-400">
          <Trash2 size={20} />
        </div>
        <div>
          <h3 className="text-sm font-bold text-white">¿Eliminar esta publicación?</h3>
          <p className="text-xs text-gray-400 mt-1">
            Se eliminará permanentemente junto con sus comentarios y foto.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPostToDelete(null)}
            className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={confirmDeletePost}
            disabled={isDeletingPost}
            className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {isDeletingPost ? <Loader2 size={14} className="animate-spin" /> : 'Eliminar'}
          </button>
        </div>
      </AstralPortalModal>

      {/* Modal de reporte de publicación / usuario */}
      <ReportUserModal
        isOpen={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        targetType={reportTarget?.targetType || 'post'}
        targetId={reportTarget?.targetId}
        targetUserId={reportTarget?.targetUserId}
        targetLabel={reportTarget?.targetLabel}
        onReported={({ targetId, targetUserId, blocked }) => {
          if (blocked && targetUserId) {
            setPosts((prev) => prev.filter((p) => p.user_id !== targetUserId));
          } else if (targetId) {
            hidePost(targetId);
          }
        }}
      />
    </div>
  );
}

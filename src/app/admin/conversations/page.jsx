'use client';

import React, { useState, useEffect } from 'react';
import {
  MessageSquare,
  Trash2,
  RefreshCw,
  Search,
  ShieldAlert,
  X
} from 'lucide-react';
import { apiFetch } from '../../../lib/api';
import { ViewportPortal } from '../../../components/ui/ViewportPortal';

function parseUtcDate(raw) {
  if (!raw) return null;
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

function parseMediaMessage(content) {
  if (!content || typeof content !== 'string') return { kind: 'text', text: content || '' };
  const trimmed = content.trim();
  if (trimmed.startsWith('{')) {
    try {
      const p = JSON.parse(trimmed);
      if (p?.type === 'audio' && p.audioUrl) {
        return { kind: 'audio', url: p.audioUrl, duration: p.duration };
      }
      if (p?.type === 'image') {
        if (p.viewOnce) {
          return {
            kind: 'ephemeral',
            viewed: Boolean(p.viewed),
            caption: p.caption || ''
          };
        }
        if (p.imageUrl) {
          return { kind: 'image', url: p.imageUrl, caption: p.caption || '' };
        }
      }
      if (p?.type === 'reply') {
        const quote = p.replyTo ? `[↩ ${p.replyTo.senderName || 'Cita'}: "${p.replyTo.preview || ''}"]\n` : '';
        return { kind: 'text', text: `${quote}${p.text || ''}` };
      }
      if (p?.type === 'cosmic_prompt') {
        return { kind: 'text', text: `✨ [Pregunta para Dos • ${p.category || 'Conexión'}]: "${p.question || ''}"` };
      }
    } catch {}
  }
  return { kind: 'text', text: content };
}

function formatConvPreview(content) {
  const parsed = parseMediaMessage(content);
  if (parsed.kind === 'audio') return '🎤 Nota de voz';
  if (parsed.kind === 'ephemeral') return parsed.viewed ? '✨ Foto efímera (vista)' : '🔒 Foto efímera (1 vista)';
  if (parsed.kind === 'image') return parsed.caption ? `📷 ${parsed.caption}` : '📷 Foto';
  return parsed.text || 'Conversación iniciada';
}

export default function AdminConversationsPage() {
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedChat, setSelectedChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Modales integrados
  const [confirmModal, setConfirmModal] = useState(null); // { type: 'message'|'chat'|'ban', ... }
  const [banReason, setBanReason] = useState('Infracción detectada en moderación de chat.');
  const [lightboxUrl, setLightboxUrl] = useState(null);

  const fetchConversations = async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/admin/conversations');
      const data = await res.json();
      const list = data.conversations || [];
      setConversations(list);
      if (!selectedChat && list.length > 0) {
        loadMessages(list[0]);
      }
    } catch (e) {
      console.error('Error loading conversations:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConversations();
  }, []);

  const loadMessages = async (conv) => {
    setSelectedChat(conv);
    setMessagesLoading(true);
    try {
      const res = await apiFetch(`/api/admin/conversations?userA=${encodeURIComponent(conv.user_a_id)}&userB=${encodeURIComponent(conv.user_b_id)}`);
      const data = await res.json();
      setMessages(data.messages || []);
    } catch (e) {
      console.error('Error loading chat messages:', e);
    } finally {
      setMessagesLoading(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmModal) return;
    try {
      if (confirmModal.type === 'message') {
        const res = await apiFetch(`/api/admin/conversations?messageId=${confirmModal.messageId}`, {
          method: 'DELETE'
        });
        if (res.ok) {
          setMessages(prev => prev.filter(m => m.id !== confirmModal.messageId));
        }
      } else if (confirmModal.type === 'chat') {
        const res = await apiFetch(
          `/api/admin/conversations?userA=${encodeURIComponent(confirmModal.userA)}&userB=${encodeURIComponent(confirmModal.userB)}`,
          { method: 'DELETE' }
        );
        if (res.ok) {
          setMessages([]);
          setSelectedChat(null);
          fetchConversations();
        }
      } else if (confirmModal.type === 'ban') {
        await apiFetch('/api/admin/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: confirmModal.userId, action: 'ban', reason: banReason })
        });
      }
    } catch (e) {
      console.error('Error in moderation action:', e);
    } finally {
      setConfirmModal(null);
    }
  };

  const filteredConvs = conversations.filter(c =>
    c.user_a_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.user_b_name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-wide flex items-center gap-2.5">
            <MessageSquare className="w-6 h-6 text-indigo-400" />
            <span>Moderación de Conversaciones</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Supervisión preventiva de texto, fotos y notas de voz para mantener una comunidad segura.
          </p>
        </div>

        <button
          onClick={fetchConversations}
          disabled={loading}
          className="self-start md:self-auto flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Recargar Chats
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 h-[650px]">
        {/* Left: Conversations List */}
        <div className="md:col-span-5 bg-[#0a0e22] border border-slate-800/80 rounded-2xl flex flex-col overflow-hidden">
          <div className="p-3.5 border-b border-slate-800/80">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filtrar por sintonizador..."
                className="w-full pl-9 pr-3 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-400"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-800/50">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-500">Cargando conversaciones...</div>
            ) : filteredConvs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No hay conversaciones activas.</div>
            ) : (
              filteredConvs.map((conv, idx) => {
                const isSelected = selectedChat?.user_a_id === conv.user_a_id && selectedChat?.user_b_id === conv.user_b_id;
                return (
                  <div
                    key={idx}
                    onClick={() => loadMessages(conv)}
                    className={`p-3.5 cursor-pointer transition-colors flex items-start gap-3 ${
                      isSelected ? 'bg-indigo-950/40 border-l-2 border-indigo-400' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex -space-x-2 shrink-0 pt-0.5">
                      <img
                        src={conv.user_a_image}
                        alt={conv.user_a_name}
                        className="w-7 h-7 rounded-full object-cover border border-cyan-400/50 bg-slate-900"
                      />
                      <img
                        src={conv.user_b_image}
                        alt={conv.user_b_name}
                        className="w-7 h-7 rounded-full object-cover border border-indigo-400/50 bg-slate-900"
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-white truncate">
                          {conv.user_a_name} & {conv.user_b_name}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono shrink-0">
                          {conv.message_count} msgs
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {formatConvPreview(conv.last_message)}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Message Transcript Viewer */}
        <div className="md:col-span-7 bg-[#0a0e22] border border-slate-800/80 rounded-2xl flex flex-col overflow-hidden">
          {selectedChat ? (
            <>
              <div className="p-4 border-b border-slate-800/80 bg-slate-900/50 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-white flex items-center gap-2">
                    <span>{selectedChat.user_a_name}</span>
                    <span className="text-slate-500">↔</span>
                    <span>{selectedChat.user_b_name}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                    {selectedChat.user_a_id} • {selectedChat.user_b_id}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setConfirmModal({ type: 'ban', userId: selectedChat.user_a_id, userName: selectedChat.user_a_name })}
                    className="px-2 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-medium flex items-center gap-1"
                    title={`Banear a ${selectedChat.user_a_name}`}
                  >
                    <ShieldAlert className="w-3 h-3" /> Banear A
                  </button>
                  <button
                    onClick={() => setConfirmModal({ type: 'ban', userId: selectedChat.user_b_id, userName: selectedChat.user_b_name })}
                    className="px-2 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-medium flex items-center gap-1"
                    title={`Banear a ${selectedChat.user_b_name}`}
                  >
                    <ShieldAlert className="w-3 h-3" /> Banear B
                  </button>
                  <button
                    onClick={() => setConfirmModal({ type: 'chat', userA: selectedChat.user_a_id, userB: selectedChat.user_b_id })}
                    className="px-2 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[10px] font-medium flex items-center gap-1"
                    title="Eliminar conversación completa"
                  >
                    <Trash2 className="w-3 h-3" /> Vaciar Chat
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messagesLoading ? (
                  <div className="p-8 text-center text-xs text-slate-500">Cargando mensajes del vínculo...</div>
                ) : messages.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">No hay mensajes registrados en este chat.</div>
                ) : (
                  messages.map((msg) => {
                    const isUserA = msg.sender_id === selectedChat.user_a_id;
                    const media = parseMediaMessage(msg.content);
                    return (
                      <div
                        key={msg.id}
                        className={`p-3 rounded-xl border max-w-[85%] relative group text-xs ${
                          isUserA
                            ? 'bg-cyan-950/30 border-cyan-500/20 text-slate-200 mr-auto'
                            : 'bg-indigo-950/30 border-indigo-500/20 text-slate-200 ml-auto'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-4 mb-1">
                          <span className={`font-semibold text-[11px] ${isUserA ? 'text-cyan-300' : 'text-indigo-300'}`}>
                            {msg.sender_name || msg.sender_id}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-[9px] text-slate-500 font-mono">
                              {(() => {
                                const d = parseUtcDate(msg.created_at);
                                return d ? d.toLocaleString('es-CL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
                              })()}
                            </span>
                            <button
                              onClick={() => setConfirmModal({ type: 'message', messageId: msg.id })}
                              title="Borrar mensaje"
                              className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-500/20 text-slate-500 hover:text-rose-300 transition-all"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        {media.kind === 'image' ? (
                          <div className="space-y-1.5">
                            <img
                              src={media.url}
                              alt="Adjunto de chat"
                              onClick={() => setLightboxUrl(media.url)}
                              className="rounded-lg max-h-52 w-auto object-cover cursor-pointer border border-white/10"
                            />
                            {media.caption && <p className="leading-relaxed whitespace-pre-wrap">{media.caption}</p>}
                          </div>
                        ) : media.kind === 'ephemeral' ? (
                          <div className="space-y-1">
                            <span className="inline-block px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-200 text-[11px] font-semibold">
                              {media.viewed ? '✨ Foto efímera vista y autodestruida' : '🔒 Foto efímera pendiente (1 vista)'}
                            </span>
                            {media.caption && <p className="leading-relaxed whitespace-pre-wrap">{media.caption}</p>}
                          </div>
                        ) : media.kind === 'audio' ? (
                          <audio controls src={media.url} className="h-8 max-w-full" preload="metadata" />
                        ) : (
                          <p className="leading-relaxed whitespace-pre-wrap">{media.text}</p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <div className="p-3 border-t border-slate-800/80 bg-slate-900/30 text-[10px] text-slate-500 text-center font-mono">
                Los mensajes eliminados desaparecen instantáneamente de las pantallas de ambos usuarios.
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-500">
              <MessageSquare className="w-8 h-8 mb-2 opacity-30" />
              <p className="text-xs">Selecciona una conversación del listado para inspeccionar los mensajes.</p>
            </div>
          )}
        </div>
      </div>

      {/* Modal de Confirmación / Baneo */}
      {confirmModal && (
        <ViewportPortal>
        <div className="fixed inset-0 w-screen h-[100dvh] z-[99999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#0c1228] border border-cyan-500/30 rounded-2xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white">
              {confirmModal.type === 'message'
                ? 'Eliminar Mensaje'
                : confirmModal.type === 'chat'
                  ? 'Vaciar Conversación'
                  : `Banear a ${confirmModal.userName}`}
            </h3>
            {confirmModal.type === 'ban' ? (
              <textarea
                rows={3}
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                className="w-full p-3 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-amber-400"
              />
            ) : (
              <p className="text-xs text-slate-300">
                {confirmModal.type === 'chat'
                  ? 'Se eliminarán todos los mensajes de esta conversación.'
                  : '¿Deseas eliminar este mensaje por motivos de moderación?'}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmAction}
                className={`px-4 py-2 rounded-xl text-white text-xs font-semibold ${
                  confirmModal.type === 'ban' ? 'bg-amber-600 hover:bg-amber-500' : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
        </ViewportPortal>
      )}

      {/* Lightbox para fotos */}
      {lightboxUrl && (
        <ViewportPortal>
        <div onClick={() => setLightboxUrl(null)} className="fixed inset-0 w-screen h-[100dvh] z-[99999] bg-black/90 flex items-center justify-center p-4">
          <button onClick={() => setLightboxUrl(null)} className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white">
            <X className="w-5 h-5" />
          </button>
          <img src={lightboxUrl} alt="Vista previa" className="max-w-full max-h-[85vh] rounded-xl object-contain" />
        </div>
        </ViewportPortal>
      )}
    </div>
  );
}

import { CheckCircle2, Trash2, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';

import { supabase } from '../lib/supabase';

/**
 * Denuncias de Comunidades (Migración 018): publicaciones, salas y usuarios
 * denunciados desde la app. Apple pide revisarlas dentro de las 24 horas.
 */
interface CommunityReportRow {
  id: string;
  target_type: 'post' | 'community' | 'user';
  post_id: string | null;
  community_id: string | null;
  reported_user_id: string | null;
  reported_username: string;
  content_snapshot: string;
  reason: 'offensive' | 'spam' | 'harassment' | 'other';
  status: 'open' | 'resolved' | 'dismissed';
  created_at: string;
  communities?: { name: string } | null;
}

const REASON_LABEL: Record<CommunityReportRow['reason'], string> = {
  offensive: 'Ofensivo o inapropiado',
  harassment: 'Acoso',
  spam: 'Spam',
  other: 'Otro',
};

const TARGET_LABEL: Record<CommunityReportRow['target_type'], string> = {
  post: 'Publicación',
  community: 'Sala',
  user: 'Usuario',
};

export function CommunityReportsPage() {
  const [rows, setRows] = useState<CommunityReportRow[]>([]);
  const [filter, setFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  const loadRows = async () => {
    if (!supabase) return;
    setLoading(true);
    let query = supabase
      .from('content_reports')
      .select(
        'id, target_type, post_id, community_id, reported_user_id, reported_username, content_snapshot, reason, status, created_at, communities(name)'
      )
      .order('created_at', { ascending: false })
      .limit(100);
    if (filter === 'open') query = query.eq('status', 'open');
    if (filter === 'resolved') query = query.neq('status', 'open');
    const { data, error } = await query;
    if (error) setMessage(`No se pudieron cargar las denuncias: ${error.message}`);
    setRows((data ?? []) as unknown as CommunityReportRow[]);
    setLoading(false);
  };

  useEffect(() => {
    void loadRows();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const updateStatus = async (id: string, status: 'resolved' | 'dismissed') => {
    if (!supabase) return;
    await supabase
      .from('content_reports')
      .update({ status, resolved_at: new Date().toISOString() })
      .eq('id', id);
    await loadRows();
  };

  const removeContent = async (row: CommunityReportRow) => {
    if (!supabase) return;
    const isRoom = row.target_type === 'community';
    const what = isRoom
      ? `la sala «${row.communities?.name ?? row.community_id}» con todas sus publicaciones`
      : 'esta publicación';
    if (!window.confirm(`¿Borrar ${what}? No se puede deshacer.`)) return;
    const { error } = isRoom
      ? await supabase.from('communities').delete().eq('id', row.community_id)
      : await supabase.from('community_posts').delete().eq('id', row.post_id);
    if (error) {
      setMessage(`No se pudo borrar: ${error.message}`);
      return;
    }
    setMessage(isRoom ? 'Sala borrada.' : 'Publicación borrada.');
    await updateStatus(row.id, 'resolved');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Denuncias de comunidades</h1>
          <p className="page-sub">
            Publicaciones, salas y usuarios denunciados desde la app. Revisalas dentro de las 24
            horas: borrá el contenido si incumple las normas o descartá la denuncia.
          </p>
        </div>
      </div>

      <div className="toolbar">
        {(['open', 'resolved', 'all'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            className={`btn btn-sm ${filter === tab ? 'btn-primary' : ''}`}
            onClick={() => setFilter(tab)}
          >
            {tab === 'open' ? 'Abiertas' : tab === 'resolved' ? 'Cerradas' : 'Todas'}
          </button>
        ))}
      </div>

      {message ? <div className="card" style={{ marginBottom: 12 }}>{message}</div> : null}

      {loading ? (
        <div className="card">Cargando denuncias…</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Qué</th>
                <th>Contenido denunciado</th>
                <th>Motivo</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const canRemove =
                  (r.target_type === 'post' && r.post_id) ||
                  (r.target_type === 'community' && r.community_id);
                return (
                  <tr key={r.id}>
                    <td style={{ whiteSpace: 'nowrap', fontSize: 13 }}>
                      {new Date(r.created_at).toLocaleString('es-PY')}
                    </td>
                    <td>
                      <strong>{TARGET_LABEL[r.target_type]}</strong>
                      <div style={{ fontSize: 12, color: 'var(--ink2)' }}>
                        {r.reported_username ? `@${r.reported_username}` : '—'}
                        {r.communities?.name ? ` · ${r.communities.name}` : ''}
                      </div>
                    </td>
                    <td style={{ maxWidth: 360, whiteSpace: 'pre-wrap' }}>
                      {r.content_snapshot || '—'}
                      {r.status === 'open' && !canRemove && r.target_type !== 'user' ? (
                        <div style={{ fontSize: 12, color: 'var(--ink2)' }}>
                          Ya fue borrado.
                        </div>
                      ) : null}
                    </td>
                    <td>{REASON_LABEL[r.reason] ?? r.reason}</td>
                    <td>
                      <span
                        className={`chip ${
                          r.status === 'open' ? 'red' : r.status === 'resolved' ? 'green' : ''
                        }`}
                      >
                        {r.status === 'open'
                          ? 'Abierta'
                          : r.status === 'resolved'
                            ? 'Resuelta'
                            : 'Descartada'}
                      </span>
                    </td>
                    <td>
                      {r.status === 'open' ? (
                        <div className="row-actions">
                          {canRemove ? (
                            <button
                              type="button"
                              className="btn btn-sm btn-soft"
                              onClick={() => void removeContent(r)}
                            >
                              <Trash2 size={14} />{' '}
                              {r.target_type === 'community' ? 'Borrar sala' : 'Borrar publicación'}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => void updateStatus(r.id, 'resolved')}
                          >
                            <CheckCircle2 size={14} /> Resuelta
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => void updateStatus(r.id, 'dismissed')}
                          >
                            <XCircle size={14} /> Descartar
                          </button>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ color: 'var(--ink2)' }}>
                    No hay denuncias en esta vista.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

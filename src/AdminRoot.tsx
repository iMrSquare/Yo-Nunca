import { useEffect, useRef, useState } from 'react';
import type { QuestionList, Stats } from './types';
import { THEME } from './theme';
import { fetchAdminLists, fetchStats, saveLists, fetchChallenges, saveChallenges, loginAdmin, hasAdminSession, deleteGameRemote, type AdminResult } from './storage';
import { SEED_LIST_IDS } from './seed';
import Admin, { type AdminTab } from './screens/Admin/Admin';

const t = THEME;
const PALETTE = ['#5b8def', '#2bb673', '#ff5d8f', '#f5a623', '#9b5cff', '#ff7a45', '#ff2e6e', '#16b89a', '#e0ad63'];

function PasswordGate({ expired, onUnlock }: { expired: boolean; onUnlock: () => void }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const submit = async () => {
    if (checking) return;
    setChecking(true);
    const failure = await loginAdmin(value);
    setChecking(false);
    if (failure === null) {
      onUnlock();
    } else {
      setError(failure);
      setValue('');
      setTimeout(() => setError(null), 4000);
    }
  };

  return (
    <div style={{ height: '100%', background: t.bg, display: 'flex', justifyContent: 'center', alignItems: 'center', fontFamily: t.fontBody, color: t.text }}>
      <div style={{ width: '100%', maxWidth: 340, padding: '0 30px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20 }}>
        <div style={{ fontFamily: t.fontHead, fontWeight: 700, fontSize: 32, lineHeight: 1, ...t.titleStyle }}>Ajustes</div>
        <div style={{ fontSize: 14, color: t.dim, textAlign: 'center' }}>
          {expired ? 'La sesión ha caducado. Vuelve a entrar para continuar sin perder los cambios.' : 'Introduce la contraseña para continuar'}
        </div>

        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input
            type="password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
            placeholder="Contraseña"
            autoFocus
            style={{
              width: '100%', padding: '16px 18px', borderRadius: t.radius,
              background: t.surface, border: `1.5px solid ${error ? '#ff5a6a' : t.border}`,
              color: t.text, fontSize: 16, outline: 'none',
              transition: 'border-color .2s',
            }}
          />
          {error && (
            <div style={{ fontSize: 13, color: '#ff5a6a', textAlign: 'center' }}>{error}</div>
          )}
          <button
            onClick={submit}
            disabled={checking}
            style={{ width: '100%', padding: 16, borderRadius: t.radius, background: t.heroGrad, color: t.accentText, fontFamily: t.fontHead, fontWeight: 700, fontSize: 16, boxShadow: t.btnShadow, opacity: checking ? 0.7 : 1 }}
          >
            {checking ? 'Comprobando…' : 'Entrar'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminRoot() {
  const [unlocked, setUnlocked] = useState(hasAdminSession);
  const [expired, setExpired] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [adminTab, setAdminTab] = useState<AdminTab>('lists');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [lists, setLists] = useState<QuestionList[] | null>(null);
  const [challenges, setChallenges] = useState<string[] | null>(null);
  const [stats, setStats] = useState<Stats>({ games: 0, questions: 0, challenges: 0, byCat: {}, recent: [] });
  const dirty = useRef(false);
  const dirtyChallenges = useRef(false);

  useEffect(() => {
    fetchChallenges().then((cs) => setChallenges((cur) => cur ?? cs));
  }, []);

  // Si el servidor rechaza la sesión se vuelve a pedir la contraseña. Los cambios
  // siguen en memoria y se guardan al entrar de nuevo (los efectos dependen de `unlocked`).
  const checkSession = (result: AdminResult) => {
    if (result !== 'unauthorized' || hasAdminSession()) return;
    setExpired(true);
    setUnlocked(false);
  };

  // Las estadísticas y las listas completas exigen sesión, así que se piden tras entrar
  useEffect(() => {
    if (!unlocked) return;
    fetchStats().then((result) => {
      if (typeof result === 'string') checkSession(result);
      else setStats(result);
    });
  }, [unlocked]);

  useEffect(() => {
    if (!unlocked || lists || loadError) return;
    fetchAdminLists().then((result) => {
      if (Array.isArray(result)) setLists((cur) => cur ?? result);
      else if (result === 'unauthorized') checkSession(result);
      else setLoadError(true);
    });
  }, [unlocked, lists, loadError]);

  // Guarda en el servidor con un pequeño debounce, solo tras cambios del usuario
  useEffect(() => {
    if (!unlocked || !lists || !dirty.current) return;
    const id = setTimeout(() => {
      saveLists(lists).then((result) => {
        checkSession(result);
        setSaveError(result === 'error');
      });
    }, 500);
    return () => clearTimeout(id);
  }, [lists, unlocked]);

  useEffect(() => {
    if (!unlocked || !challenges || !dirtyChallenges.current) return;
    const id = setTimeout(() => {
      saveChallenges(challenges).then((result) => {
        checkSession(result);
        setSaveError(result === 'error');
      });
    }, 500);
    return () => clearTimeout(id);
  }, [challenges, unlocked]);

  if (!unlocked) return <PasswordGate expired={expired} onUnlock={() => setUnlocked(true)} />;

  const mutateLists = (fn: (ls: QuestionList[]) => QuestionList[]) => {
    dirty.current = true;
    setLists((ls) => (ls ? fn(ls) : ls));
  };

  const updateList = (id: string, fn: (l: QuestionList) => QuestionList) =>
    mutateLists((ls) => ls.map((l) => (l.id === id ? fn(l) : l)));

  const newList = () => {
    const id = 'c' + Date.now();
    const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    mutateLists((ls) => [...ls, { id, name: 'Mi lista', color, questions: [] }]);
    setEditingId(id);
  };

  const importList = (data: { name?: string; color?: string; questions: string[] }) => {
    const id = 'c' + Date.now();
    const color = data.color && /^#[0-9a-f]{3,8}$/i.test(data.color) ? data.color : PALETTE[Math.floor(Math.random() * PALETTE.length)];
    const name = data.name?.trim() || 'Lista importada';
    mutateLists((ls) => [...ls, { id, name, color, questions: data.questions }]);
    setEditingId(id);
  };

  const mutateChallenges = (fn: (cs: string[]) => string[]) => {
    dirtyChallenges.current = true;
    setChallenges((cs) => (cs ? fn(cs) : cs));
  };

  const addChallenge = (text: string) => mutateChallenges((cs) => [text, ...cs]);
  const updateChallenge = (i: number, text: string) => mutateChallenges((cs) => cs.map((c, j) => (j === i ? text : c)));
  const deleteChallenge = (i: number) => mutateChallenges((cs) => cs.filter((_, j) => j !== i));
  const importChallenges = (texts: string[]) => mutateChallenges(() => texts);

  const deleteList = () => {
    const id = editingId;
    if (!id || SEED_LIST_IDS.has(id)) return;
    mutateLists((ls) => ls.filter((l) => l.id !== id));
    setEditingId(null);
    setAdminTab('lists');
  };

  const deleteGame = (id: number) => {
    setStats((s) => ({ ...s, games: Math.max(0, s.games - 1), recent: s.recent.filter((r) => r.id !== id) }));
    deleteGameRemote(id).then(async (deleted) => {
      checkSession(deleted);
      if (deleted === 'unauthorized') return;
      const result = await fetchStats();
      if (typeof result === 'string') checkSession(result);
      else setStats(result);
    });
  };

  const adminBack = () => {
    if (editingId) setEditingId(null);
    else window.location.href = '/';
  };

  if (!lists || !challenges) {
    return (
      <div style={{ height: '100%', background: t.bg, display: 'flex', flexDirection: 'column', gap: 16, justifyContent: 'center', alignItems: 'center', fontFamily: t.fontBody, color: t.dim }}>
        {loadError ? (
          <>
            No se pudieron cargar las listas
            <button onClick={() => setLoadError(false)} style={{ padding: '10px 18px', borderRadius: 99, background: t.surface2, color: t.text, fontWeight: 600, fontSize: 14 }}>
              Reintentar
            </button>
          </>
        ) : 'Cargando…'}
      </div>
    );
  }

  return (
    <div style={{ height: '100%', background: t.bg, display: 'flex', justifyContent: 'center', alignItems: 'stretch', fontFamily: t.fontBody, color: t.text }}>
      <div style={{ width: '100%', maxWidth: 460, height: '100%', position: 'relative', display: 'flex', flexDirection: 'column', overflow: 'hidden', paddingTop: 'env(safe-area-inset-top, 0px)' }}>
        {saveError && (
          <div role="alert" style={{ margin: '14px 24px 0', padding: '12px 14px', borderRadius: 14, border: '1px solid #ff5a6a', color: '#ff5a6a', fontSize: 13, lineHeight: 1.4 }}>
            No se han podido guardar los últimos cambios. Si sigue ocurriendo, recarga la página.
          </div>
        )}
        <Admin
          t={t}
          lists={lists}
          challenges={challenges}
          stats={stats}
          adminTab={adminTab}
          editingId={editingId}
          onBack={adminBack}
          onTab={setAdminTab}
          onEditList={(id) => setEditingId(id)}
          onNewList={newList}
          onImportList={importList}
          onRename={(name) => editingId && updateList(editingId, (l) => ({ ...l, name }))}
          onAddQuestion={(text) => editingId && updateList(editingId, (l) => ({ ...l, questions: [text, ...l.questions] }))}
          onUpdateQuestion={(i, val) => editingId && updateList(editingId, (l) => ({ ...l, questions: l.questions.map((q, j) => (j === i ? val : q)) }))}
          onDeleteQuestion={(i) => editingId && updateList(editingId, (l) => ({ ...l, questions: l.questions.filter((_, j) => j !== i) }))}
          onSetPassword={(pwd) => editingId && !SEED_LIST_IDS.has(editingId) && updateList(editingId, (l) => ({ ...l, password: pwd, hasPassword: !!pwd }))}
          onDeleteList={deleteList}
          editingLocked={!!editingId && SEED_LIST_IDS.has(editingId)}
          onAddChallenge={addChallenge}
          onUpdateChallenge={updateChallenge}
          onDeleteChallenge={deleteChallenge}
          onImportChallenges={importChallenges}
          onDeleteGame={deleteGame}
        />
      </div>
    </div>
  );
}

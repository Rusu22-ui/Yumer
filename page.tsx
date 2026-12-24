'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase, supabaseReady } from '@/lib/supabase';
import { Anime, Episode, trending, rail, searchAnime, browse, episodes, airedCount } from '@/lib/kitsu';

type Tab = 'home' | 'catalog' | 'calendar' | 'list' | 'community' | 'chat';
const TABS: [Tab, string][] = [['home','Acasă'],['catalog','Catalog'],['calendar','Calendar'],['list','Lista mea'],['community','Comunitate'],['chat','Chat']];

function seasonInfo() {
  const now = new Date(), m = now.getMonth(), h = now.getHours();
  const season = m === 11 || m < 2 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn';
  const label = { winter: 'Iarnă', spring: 'Primăvară', summer: 'Vară', autumn: 'Toamnă' }[season];
  const day = h >= 7 && h < 20;
  return { season, label, day, moment: day ? 'Zi' : 'Noapte' };
}
function Countdown({ to }: { to: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const diff = new Date(to).getTime() - now;
  if (diff <= 0) return <span className="count">a apărut deja</span>;
  const d = Math.floor(diff / 864e5), h = Math.floor(diff / 36e5) % 24, mi = Math.floor(diff / 6e4) % 60, s = Math.floor(diff / 1e3) % 60;
  return <span className="count">{d}z {String(h).padStart(2,'0')}:{String(mi).padStart(2,'0')}:{String(s).padStart(2,'0')}</span>;
}
function Card({ a, onOpen }: { a: Anime; onOpen: (a: Anime) => void }) {
  return <div className="card" onClick={() => onOpen(a)}>
    {a.poster ? <img src={a.poster} alt={a.title} loading="lazy" /> : <div className="ph" />}
    <div style={{ fontWeight: 700, marginTop: 8 }}>{a.title}</div>
    <div className="mut">★ {a.rating?.toFixed(2) ?? '—'} · {a.year ?? ''} · {a.episodes ?? '?'} ep.</div>
    {a.nextRelease && <div className="mut">Ep. nou în <Countdown to={a.nextRelease} /></div>}
  </div>;
}

export default function Page() {
  const [tab, setTab] = useState<Tab>('home');
  const [rails, setRails] = useState<Record<string, Anime[]>>({});
  const [catalog, setCatalog] = useState<Anime[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Anime[] | null>(null);
  const [detail, setDetail] = useState<Anime | null>(null);
  const [eps, setEps] = useState<Episode[]>([]);
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [email, setEmail] = useState(''); const [code, setCode] = useState(''); const [codeSent, setCodeSent] = useState(false);
  const [msg, setMsg] = useState('');
  const [myList, setMyList] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [recs, setRecs] = useState<any[]>([]);
  const [chat, setChat] = useState<any[]>([]);
  const [chatText, setChatText] = useState('');
  const season = useMemo(seasonInfo, []);
  const detailScroll = useRef<HTMLDivElement>(null);

  // Refresh stays on page: tab lives in URL hash.
  useEffect(() => {
    const h = location.hash.replace('#', '') as Tab;
    if (TABS.some(([t]) => t === h)) setTab(h);
  }, []);
  const go = (t: Tab) => { setTab(t); history.replaceState(null, '', `#${t}`); window.scrollTo({ top: 0 }); };

  useEffect(() => {
    document.body.className = `${season.season}${season.day ? ' day' : ''}`;
    (async () => {
      try {
        const [tr, pop, top, cur, up] = await Promise.all([
          trending(), rail('-userCount'), rail('-averageRating'),
          rail('-userCount', '&filter[status]=current'), rail('-userCount', '&filter[status]=upcoming'),
        ]);
        setRails({ 'Trending acum': tr, 'Sezonul curent': cur, 'Cele mai bine cotate': top, 'Cele mai populare': pop, 'În curând': up });
        setCatalog(pop);
      } catch { setMsg('Catalogul nu s-a putut încărca. Reîncarcă pagina.'); }
    })();
  }, [season]);

  const loadSocial = async () => {
    if (!supabase) return;
    const [p, r, rc, c] = await Promise.all([
      supabase.from('profiles').select('*'),
      supabase.from('reviews').select('*').order('created_at', { ascending: false }).limit(50),
      supabase.from('recommendations').select('*').order('created_at', { ascending: false }).limit(50),
      supabase.from('chat_messages').select('*').order('created_at').limit(200),
    ]);
    setMembers(p.data ?? []); setReviews(r.data ?? []); setRecs(rc.data ?? []); setChat(c.data ?? []);
  };
  const loadMine = async (uid: string) => {
    if (!supabase) return;
    const [{ data: prof }, { data: wl }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', uid).single(),
      supabase.from('watchlist').select('*').eq('user_id', uid),
    ]);
    setProfile(prof); setMyList(wl ?? []);
  };
  useEffect(() => {
    loadSocial();
    const sb = supabase;
    if (!sb) return;
    sb.auth.getUser().then(({ data }) => { setUser(data.user); if (data.user) loadMine(data.user.id); });
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user ?? null);
      if (session?.user) loadMine(session.user.id); else { setProfile(null); setMyList([]); }
    });
    const channel = sb.channel('chat').on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'chat_messages' },
      (payload) => setChat(prev => [...prev, payload.new])).subscribe();
    return () => { sub.subscription.unsubscribe(); sb.removeChannel(channel); };
  }, []);

  const openDetail = async (a: Anime) => { setDetail(a); setEps([]); try { setEps(await episodes(a.id)); } catch {} };
  const doSearch = async () => { if (query.trim()) setResults(await searchAnime(query.trim()).catch(() => [])); };
  const moreCatalog = async () => { const next = await browse(catalog.length).catch(() => []); setCatalog(prev => [...prev, ...next]); };

  // --- Auth: Google OAuth (no password ever touches YumeRO) or email code ---
  const googleLogin = async () => {
    if (!supabase) return setMsg('Supabase nu e configurat încă (vezi README).');
    await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } });
  };
  const sendCode = async () => {
    if (!supabase) return setMsg('Supabase nu e configurat încă (vezi README).');
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin } });
    if (error) setMsg(error.message); else { setCodeSent(true); setMsg('Cod trimis pe email. Verifică inbox + spam.'); }
  };
  const verifyCode = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
    if (error) setMsg(error.message); else { setAuthOpen(false); setMsg(''); }
  };

  const saveToList = async (a: Anime, status: string, progress: number) => {
    if (!supabase || !user) { setAuthOpen(true); return; }
    const cap = airedCount(a, eps);
    const safe = cap != null ? Math.min(progress, cap) : progress; // never above aired
    await supabase.from('watchlist').upsert({
      user_id: user.id, anime_id: a.id, title: a.title, poster: a.poster,
      status, progress: safe, total_episodes: a.episodes, updated_at: new Date().toISOString(),
    });
    loadMine(user.id); loadSocial();
  };
  const nameOf = (uid: string) => members.find(m => m.id === uid)?.display_name ?? 'Membru';
  const avatarOf = (uid: string) => members.find(m => m.id === uid)?.avatar_url;

  const airing = (rails['Sezonul curent'] ?? []).filter(a => a.nextRelease)
    .sort((x, y) => +new Date(x.nextRelease!) - +new Date(y.nextRelease!));

  return <div>
    <div className="particles">{Array.from({ length: 40 }).map((_, i) =>
      <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDuration: `${7 + (i % 7)}s`, animationDelay: `${-i}s`, opacity: season.day ? .25 : .7 }} />)}</div>
    <header>
      <div className="logo" onClick={() => go('home')}>夢 Yume<span>RO</span></div>
      <span className="chip">{season.label} · {season.moment}</span>
      <div className="spacer" />
      {user
        ? <button className="btn ghost" onClick={() => setAccountOpen(true)}>
            {profile?.avatar_url && <img className="avatar" src={profile.avatar_url} alt="" />} {profile?.display_name ?? 'Contul meu'}
          </button>
        : <button className="btn" onClick={() => setAuthOpen(true)}>Cont</button>}
    </header>

    <main style={{ paddingBottom: 90, position: 'relative', zIndex: 1 }}>
      {msg && <p className="mut">{msg}</p>}
      {!supabaseReady && <p className="mut">Mod demo catalog: conturile/chatul pornesc după configurarea Supabase (README).</p>}

      {tab === 'home' && Object.entries(rails).map(([title, list]) => <section key={title}>
        <h2>{title}</h2><div className="rail">{list.map(a => <Card key={a.id} a={a} onOpen={openDetail} />)}</div>
      </section>)}

      {tab === 'catalog' && <>
        <h2>Catalog</h2>
        <div className="row"><input placeholder="Caută anime… (ex. narut)" value={query}
          onChange={e => setQuery(e.target.value)} onKeyDown={e => e.key === 'Enter' && doSearch()} style={{ flex: 1 }} />
          <button className="btn" onClick={doSearch}>Caută</button></div>
        <div className="grid" style={{ marginTop: 16 }}>
          {(results ?? catalog).map(a => <Card key={a.id} a={a} onOpen={openDetail} />)}
        </div>
        {!results && <p><button className="btn ghost" onClick={moreCatalog}>Încarcă mai multe</button></p>}
      </>}

      {tab === 'calendar' && <><h2>Calendar episoade</h2>
        {airing[0] && <p>Următorul episod: <b>{airing[0].title}</b> în <Countdown to={airing[0].nextRelease!} /></p>}
        {airing.map(a => <div key={a.id} className="msg row" onClick={() => openDetail(a)} style={{ cursor: 'pointer' }}>
          {a.poster && <img src={a.poster} alt="" style={{ width: 44, height: 62, objectFit: 'cover', borderRadius: 8 }} />}
          <b>{a.title}</b><span className="mut">{new Date(a.nextRelease!).toLocaleString('ro-RO', { timeZone: 'Europe/Bucharest' })}</span>
          <span>în <Countdown to={a.nextRelease!} /></span></div>)}
      </>}

      {tab === 'list' && <><h2>Lista mea</h2>
        {!user && <p className="mut">Intră în cont ca să-ți vezi lista pe orice dispozitiv.</p>}
        {myList.map(w => <div key={w.anime_id} className="msg row">
          {w.poster && <img src={w.poster} alt="" style={{ width: 44, height: 62, objectFit: 'cover', borderRadius: 8 }} />}
          <b>{w.title}</b><span className="mut">{w.status} · Ep. {w.progress}/{w.total_episodes ?? '?'}</span>
        </div>)}
      </>}

      {tab === 'community' && <><h2>Comunitate</h2>
        <div className="grid">{members.map(m => <div key={m.id} className="msg">
          {m.avatar_url && <img className="avatar" src={m.avatar_url} alt="" />} <b>{m.display_name}</b>
          <div className="mut">{m.bio}</div>
          <div className="row">{(m.favorite_anime ?? []).map((f: any) =>
            f.poster && <img key={f.id} src={f.poster} alt={f.title} title={f.title} style={{ width: 44, height: 62, objectFit: 'cover', borderRadius: 8 }} />)}</div>
        </div>)}</div>
        <h2>Recenzii</h2>
        {reviews.map(r => <div key={r.id} className="msg"><b>{nameOf(r.user_id)}</b> · {r.title} · ★{r.rating}/10
          <div className="mut">{r.spoiler ? '⚠ spoiler: ' : ''}{r.body}</div></div>)}
        <h2>Recomandări</h2>
        {recs.map(r => <div key={r.id} className="msg"><b>{nameOf(r.from_user)}</b> recomandă <b>{r.title}</b>
          {r.to_user ? ` lui ${nameOf(r.to_user)}` : ' comunității'}<div className="mut">{r.message}</div></div>)}
      </>}

      {tab === 'chat' && <><h2>Chat</h2>
        {chat.map(c => <div key={c.id} className="msg">
          {avatarOf(c.user_id) && <img className="avatar" src={avatarOf(c.user_id)} alt="" />} <b>{nameOf(c.user_id)}</b>
          {c.anime_title && <span className="mut"> despre {c.anime_title}</span>}<div>{c.body}</div></div>)}
        <div className="row"><input placeholder={user ? 'Scrie un mesaj…' : 'Intră în cont ca să scrii'}
          value={chatText} onChange={e => setChatText(e.target.value)} style={{ flex: 1 }} />
          <button className="btn" onClick={async () => {
            if (!supabase || !user) return setAuthOpen(true);
            if (!chatText.trim()) return;
            await supabase.from('chat_messages').insert({ user_id: user.id, body: chatText.trim() });
            setChatText('');
          }}>Trimite</button></div>
      </>}
    </main>

    <nav className="tabs">{TABS.map(([t, label]) =>
      <button key={t} className={tab === t ? 'on' : ''} onClick={() => go(t)}>{label}</button>)}</nav>

    {detail && <Detail a={detail} eps={eps} close={() => setDetail(null)} save={saveToList}
      user={user} members={members} refresh={loadSocial} scrollRef={detailScroll} />}

    {authOpen && <div className="sheet" onClick={() => setAuthOpen(false)}><div onClick={e => e.stopPropagation()}>
      <h2>Cont YumeRO</h2>
      <p className="mut">Login cu Google sau cod pe email. YumeRO nu îți vede și nu îți cere niciodată parola Gmail.</p>
      <button className="btn" style={{ width: '100%' }} onClick={googleLogin}>Continuă cu Google</button>
      <p className="mut" style={{ textAlign: 'center' }}>sau cod pe email</p>
      <input placeholder="Email (Gmail)" value={email} onChange={e => setEmail(e.target.value)} />
      {!codeSent
        ? <p><button className="btn ghost" style={{ width: '100%' }} onClick={sendCode}>Trimite codul</button></p>
        : <><p><input placeholder="Codul primit pe email" value={code} onChange={e => setCode(e.target.value)} /></p>
            <button className="btn" style={{ width: '100%' }} onClick={verifyCode}>Verifică codul</button></>}
      {msg && <p className="mut">{msg}</p>}
    </div></div>}

    {accountOpen && user && <AccountSheet user={user} profile={profile} close={() => setAccountOpen(false)}
      refresh={() => { loadMine(user.id); loadSocial(); }} />}
  </div>;
}

function Detail({ a, eps, close, save, user, members, refresh, scrollRef }: any) {
  const cap = airedCount(a, eps);
  const [status, setStatus] = useState('watching');
  const [progress, setProgress] = useState(0);
  const [rating, setRating] = useState(8); const [body, setBody] = useState('');
  const [toUser, setToUser] = useState('');
  const today = new Date().toISOString().slice(0, 10);
  const aired = eps.filter((e: Episode) => e.airdate && e.airdate <= today);
  const last = aired[aired.length - 1];
  const next = eps.find((e: Episode) => e.airdate && e.airdate > today);
  return <div className="sheet" onClick={close}><div ref={scrollRef} onClick={e => e.stopPropagation()}>
    <button className="btn ghost" onClick={close}>← Înapoi</button>
    {a.cover && <img src={a.cover} alt="" style={{ width: '100%', height: 220, objectFit: 'cover', borderRadius: 16, marginTop: 12 }} />}
    <h2>{a.title}</h2>
    <p className="mut">★ {a.rating?.toFixed(2) ?? '—'} · {a.year} · {a.episodes ?? '?'} episoade · {a.status === 'current' ? 'În difuzare' : a.status}</p>
    <h3>Episoade</h3>
    {last && <p>Ultimul episod apărut: <b>Ep. {last.number} — {last.title}</b> ({last.airdate})</p>}
    {a.nextRelease
      ? <p>Episodul nou apare în <Countdown to={a.nextRelease} />{next && <> · Ep. {next.number} — {next.title}</>}</p>
      : <p className="mut">Nu avem încă data următorului episod.</p>}
    <p>{a.synopsis}</p>
    <h3>Unde-l vezi legal</h3>
    <p className="row">
      <a className="btn ghost" target="_blank" rel="noreferrer" href={`https://www.crunchyroll.com/search?q=${encodeURIComponent(a.title)}`}>Crunchyroll · subtitrare EN</a>
      <a className="btn ghost" target="_blank" rel="noreferrer" href={`https://www.netflix.com/search?q=${encodeURIComponent(a.title)}`}>Netflix · posibil RO, verifică în player</a>
    </p>
    <h3>Lista mea</h3>
    <div className="row">
      <select value={status} onChange={e => setStatus(e.target.value)} style={{ width: 'auto' }}>
        <option value="watching">Mă uit</option><option value="planned">De văzut</option>
        <option value="completed">Terminat</option><option value="paused">În pauză</option><option value="dropped">Abandonat</option>
      </select>
      <select value={progress} onChange={e => setProgress(Number(e.target.value))} style={{ width: 'auto' }}>
        <option value={0}>Niciun episod încă</option>
        {aired.map((e: Episode) => <option key={e.number} value={e.number}>Ep. {e.number} — {e.title}</option>)}
      </select>
      <span className="mut">/ {a.episodes ?? '?'}{cap != null && progress >= cap && a.nextRelease
        ? <> · Ești la zi · Ep. {cap + 1} în <Countdown to={a.nextRelease} /></> : null}</span>
      <button className="btn" onClick={() => save(a, status, progress)}>Salvează</button>
    </div>
    <h3>Recenzia ta</h3>
    <div className="row"><select value={rating} onChange={e => setRating(Number(e.target.value))} style={{ width: 'auto' }}>
      {[1,2,3,4,5,6,7,8,9,10].map(n => <option key={n} value={n}>★ {n}</option>)}</select>
      <input placeholder="Părerea ta (opțional)" value={body} onChange={e => setBody(e.target.value)} style={{ flex: 1 }} />
      <button className="btn ghost" onClick={async () => {
        if (!supabase || !user) return;
        await supabase.from('reviews').upsert({ user_id: user.id, anime_id: a.id, title: a.title, rating, body });
        refresh();
      }}>Publică</button></div>
    <h3>Recomandă</h3>
    <div className="row"><select value={toUser} onChange={e => setToUser(e.target.value)} style={{ width: 'auto' }}>
      <option value="">Toată comunitatea</option>
      {members.filter((m: any) => m.id !== user?.id).map((m: any) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
      </select>
      <button className="btn ghost" onClick={async () => {
        if (!supabase || !user) return;
        await supabase.from('recommendations').insert({
          from_user: user.id, to_user: toUser || null, anime_id: a.id, title: a.title, poster: a.poster });
        refresh();
      }}>Recomandă</button></div>
  </div></div>;
}

function AccountSheet({ user, profile, close, refresh }: any) {
  const [name, setName] = useState(profile?.display_name ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [avatar, setAvatar] = useState(profile?.avatar_url ?? '');
  const [favs, setFavs] = useState<any[]>(profile?.favorite_anime ?? []);
  const [q, setQ] = useState(''); const [found, setFound] = useState<Anime[]>([]);
  const pickPhoto = (f: File) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const s = Math.min(img.width, img.height);
      c.getContext('2d')!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256);
      setAvatar(c.toDataURL('image/jpeg', 0.85));
    };
    img.src = URL.createObjectURL(f);
  };
  return <div className="sheet" onClick={close}><div onClick={e => e.stopPropagation()}>
    <h2>Contul meu</h2>
    <p className="mut">{user.email}</p>
    <div className="row">{avatar && <img className="avatar" src={avatar} alt="" style={{ width: 72, height: 72 }} />}
      <label className="btn ghost">Poză de profil<input type="file" accept="image/*" hidden
        onChange={e => e.target.files?.[0] && pickPhoto(e.target.files[0])} /></label></div>
    <p><input placeholder="Numele afișat" value={name} onChange={e => setName(e.target.value)} /></p>
    <p><textarea placeholder="Bio" value={bio} onChange={e => setBio(e.target.value)} /></p>
    <h3>Anime-uri favorite (max 5)</h3>
    <div className="row">{favs.map((f, i) => <span key={f.id} className="chip">#{i + 1} {f.title}
      <button onClick={() => setFavs(favs.filter(x => x.id !== f.id))}>×</button></span>)}</div>
    <div className="row" style={{ marginTop: 10 }}>
      <input placeholder="Caută anime favorit sau avatar…" value={q} onChange={e => setQ(e.target.value)} style={{ flex: 1 }} />
      <button className="btn ghost" onClick={async () => setFound(await searchAnime(q).catch(() => []))}>Caută</button></div>
    <div className="grid" style={{ marginTop: 12 }}>{found.slice(0, 12).map(a => <div key={a.id} className="card">
      {a.poster && <img src={a.poster} alt={a.title} />}<div className="mut">{a.title}</div>
      <div className="row">
        <button className="btn ghost" onClick={() => favs.length < 5 && !favs.some(f => f.id === a.id) &&
          setFavs([...favs, { id: a.id, title: a.title, poster: a.poster }])}>+ Favorit</button>
        <button className="btn ghost" onClick={() => a.poster && setAvatar(a.poster)}>Avatar</button>
      </div></div>)}</div>
    <p className="row" style={{ marginTop: 16 }}>
      <button className="btn" onClick={async () => {
        if (!supabase) return;
        await supabase.from('profiles').upsert({ id: user.id, display_name: name, bio, avatar_url: avatar, favorite_anime: favs });
        refresh(); close();
      }}>Salvează profilul</button>
      <button className="btn ghost" onClick={async () => { await supabase?.auth.signOut(); close(); }}>Ieși din cont</button>
    </p>
  </div></div>;
}

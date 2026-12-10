import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChevronRight,
  Image as ImageIcon,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";

type FamilyMember = {
  name: string;
  role: string;
  initials: string;
  avatar: string;
};

type Photo = {
  id: string;
  src: string;
  alt: string;
  caption: string;
  date: string;
};

type Album = {
  id: string;
  title: string;
  year: string;
  dateLabel: string;
  location: string;
  story: string;
  cover: string;
  photoCount: number;
  photos: Photo[];
};

const members: FamilyMember[] = [
  { name: "Maya Lin", role: "Family owner", initials: "ML", avatar: "avatar-sage" },
  { name: "Aung Min", role: "Member", initials: "AM", avatar: "avatar-coral" },
  { name: "Nora Lin", role: "Member", initials: "NL", avatar: "avatar-mustard" },
  { name: "David Lin", role: "Member", initials: "DL", avatar: "avatar-plum" },
];

const albums: Album[] = [
  {
    id: "coastline",
    title: "The coastline we keep coming back to",
    year: "2025",
    dateLabel: "Sep 14–17, 2025",
    location: "Ngapali, Myanmar",
    story: "Three slow mornings by the water, a very competitive shell-collecting contest, and the sunset everyone still talks about.",
    cover: "https://images.unsplash.com/photo-1500534623283-312aade485b7?auto=format&fit=crop&w=1100&q=86",
    photoCount: 18,
    photos: [
      { id: "coast-1", src: "https://images.unsplash.com/photo-1500534623283-312aade485b7?auto=format&fit=crop&w=1400&q=86", alt: "Quiet beach in the morning", caption: "First light, before anyone had found coffee.", date: "September 14, 2025" },
      { id: "coast-2", src: "https://images.unsplash.com/photo-1473116763249-2faaef81ccda?auto=format&fit=crop&w=1000&q=86", alt: "Aerial view of a tropical beach", caption: "The long way back to the hotel.", date: "September 14, 2025" },
      { id: "coast-3", src: "https://images.unsplash.com/photo-1510414842594-a61c69b5ae57?auto=format&fit=crop&w=1000&q=86", alt: "Blue ocean and rocks", caption: "Nora said she could hear the sea thinking.", date: "September 15, 2025" },
      { id: "coast-4", src: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1000&q=86", alt: "Bright tropical shore", caption: "The afternoon that turned into a nap.", date: "September 15, 2025" },
      { id: "coast-5", src: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1000&q=86", alt: "Person looking out over a landscape", caption: "A little bit of nowhere, in the best way.", date: "September 16, 2025" },
      { id: "coast-6", src: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=86", alt: "Sunlit sea and sand", caption: "Last swim. Nobody wanted to leave.", date: "September 17, 2025" },
    ],
  },
  {
    id: "garden",
    title: "A Sunday in the garden",
    year: "2024",
    dateLabel: "May 05, 2024",
    location: "Yangon, Myanmar",
    story: "A long table, too many flowers, and the kind of afternoon where nobody checks the time.",
    cover: "https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=1100&q=86",
    photoCount: 12,
    photos: [
      { id: "garden-1", src: "https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=1400&q=86", alt: "Friends sitting together outdoors", caption: "The table was set before the guests were ready.", date: "May 05, 2024" },
      { id: "garden-2", src: "https://images.unsplash.com/photo-1527529482837-4698179dc6ce?auto=format&fit=crop&w=1000&q=86", alt: "People celebrating together", caption: "A toast to the people who always bring dessert.", date: "May 05, 2024" },
      { id: "garden-3", src: "https://images.unsplash.com/photo-1511632765486-a01980e01a18?auto=format&fit=crop&w=1000&q=86", alt: "Family laughing together", caption: "Somewhere between the second story and the third laugh.", date: "May 05, 2024" },
      { id: "garden-4", src: "https://images.unsplash.com/photo-1469571486292-0ba58a3f068b?auto=format&fit=crop&w=1000&q=86", alt: "Group walking outside", caption: "The little walk after lunch.", date: "May 05, 2024" },
    ],
  },
];

function Avatar({ member, large = false }: { member: FamilyMember; large?: boolean }) {
  return <div className={`avatar ${member.avatar}`} style={large ? { width: 36, height: 36, fontSize: 12 } : undefined}>{member.initials}</div>;
}

function Header({ activeMember, onMemberClick, onHome }: { activeMember: FamilyMember; onMemberClick: () => void; onHome: () => void }) {
  return (
    <header className="site-header">
      <button className="brand" onClick={onHome} aria-label="Go to family memories home">
        <span className="brand-mark"><Sparkles size={15} strokeWidth={1.7} /></span>
        <span><span className="brand-word">kinfolk</span><span className="brand-sub">family memories</span></span>
      </button>
      <nav className="header-nav">
        <button className="header-link" onClick={onHome}>All memories</button>
        <button className="member-chip" onClick={onMemberClick}><Avatar member={activeMember} /> {activeMember.name.split(" ")[0]} <ChevronRight size={14} /></button>
      </nav>
    </header>
  );
}

function Hero({ onBrowse }: { onBrowse: () => void }) {
  return (
    <section className="hero-wrap">
      <div className="hero">
        <div className="hero-copy">
          <div className="kicker">Our shared archive · 30 memories</div>
          <h1>The moments we keep coming back to.</h1>
          <p>A quiet corner for the photographs, stories, and small details that belong to all of us.</p>
          <div className="hero-actions">
            <button className="primary-button" onClick={onBrowse}>Browse memories <ArrowRight size={15} /></button>
            <button className="quiet-button" onClick={onBrowse}><CalendarDays size={14} /> 2025 collection</button>
          </div>
        </div>
      </div>
    </section>
  );
}

function FamilyAside({ onMemberClick }: { onMemberClick: () => void }) {
  return (
    <aside className="family-aside">
      <h3>Shared with family</h3>
      <p>Everyone in the Lin family can see these albums and add to the story.</p>
      <div className="family-list">
        {members.map(member => <div className="family-person" key={member.name}><Avatar member={member} /><div><strong>{member.name}</strong><span>{member.role}</span></div></div>)}
      </div>
      <div className="family-note"><strong>Private by default</strong> Your albums stay inside this family space. Drive files remain in the connected family account.</div>
      <button className="quiet-button" style={{ marginTop: 15, width: "100%" }} onClick={onMemberClick}><Users size={14} /> Preview as member</button>
    </aside>
  );
}

function AlbumCard({ album, onOpen }: { album: Album; onOpen: () => void }) {
  return (
    <button className="album-card" onClick={onOpen}>
      <div className="album-cover"><img src={album.cover} alt={album.title} /><span className="cover-count">{album.photoCount} photos</span></div>
      <div>
        <div className="album-meta"><span>{album.dateLabel}</span><span className="album-dot" /><span>{album.location}</span></div>
        <h3>{album.title}</h3>
        <p className="album-story">{album.story}</p>
      </div>
      <span className="album-open"><ArrowRight size={16} /></span>
    </button>
  );
}

function HomeView({ onOpenAlbum, onMemberClick }: { onOpenAlbum: (album: Album) => void; onMemberClick: () => void }) {
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const filters = ["All", "2025", "2024"];
  const filteredAlbums = useMemo(() => albums.filter(album => {
    const matchesFilter = filter === "All" || album.year === filter;
    const text = `${album.title} ${album.story} ${album.location}`.toLowerCase();
    return matchesFilter && text.includes(query.toLowerCase());
  }), [filter, query]);

  return (
    <>
      <Hero onBrowse={() => document.getElementById("albums")?.scrollIntoView({ behavior: "smooth" })} />
      <main className="content-shell" id="albums">
        <div className="section-heading"><div><div className="eyebrow">The collection</div><h2>Open a memory</h2></div><p className="section-note">Sorted by the moments we talk about most.</p></div>
        <div className="controls">
          <div className="filter-row">{filters.map(item => <button key={item} className={`filter-button ${filter === item ? "active" : ""}`} onClick={() => setFilter(item)}>{item === "All" ? "All years" : item}</button>)}</div>
          <label className="search-field"><Search size={14} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search memories" aria-label="Search memories" /></label>
        </div>
        <div className="album-layout">
          <section className="album-list" aria-label="Family albums">
            {filteredAlbums.length ? filteredAlbums.map(album => <AlbumCard key={album.id} album={album} onOpen={() => onOpenAlbum(album)} />) : <div className="empty-state">No memories match that search yet.</div>}
          </section>
          <FamilyAside onMemberClick={onMemberClick} />
        </div>
      </main>
    </>
  );
}

function DetailView({ album, onBack, onPhoto }: { album: Album; onBack: () => void; onPhoto: (photo: Photo) => void }) {
  return (
    <main className="content-shell detail-shell">
      <button className="back-button" onClick={onBack}><ArrowLeft size={15} /> Back to all memories</button>
      <section className="detail-header">
        <div><div className="kicker">{album.dateLabel} · {album.location}</div><h1>{album.title}</h1><p className="detail-story">{album.story}</p></div>
        <div className="detail-stats"><div className="stat-line"><span>Album year</span><strong>{album.year}</strong></div><div className="stat-line"><span>Photographs</span><strong>{album.photoCount}</strong></div><div className="stat-line"><span>Shared by</span><strong>Everyone</strong></div></div>
      </section>
      <div className="gallery-head"><h2>From the album</h2><p>Tap any photograph to read its caption.</p></div>
      <section className="gallery" aria-label={`${album.title} photo gallery`}>
        {album.photos.map(photo => <button className="photo-tile" key={photo.id} onClick={() => onPhoto(photo)}><img src={photo.src} alt={photo.alt} /><span className="tile-caption">{photo.caption}</span></button>)}
      </section>
    </main>
  );
}

function PhotoModal({ photo, index, total, onClose, onPrevious, onNext }: { photo: Photo; index: number; total: number; onClose: () => void; onPrevious: () => void; onNext: () => void }) {
  return <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Photo detail" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="photo-modal">
      <button className="modal-close" onClick={onClose} aria-label="Close photo"><X size={16} /></button>
      <div className="modal-image"><img src={photo.src} alt={photo.alt} /></div>
      <div className="modal-copy"><div><div className="modal-index">Memory {String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}</div><h2>{photo.caption}</h2><p>{photo.date}. This caption is stored in the family portal and stays with the photograph wherever the album is opened.</p></div><div><div className="modal-credit">Visible to every member of this family</div><div className="modal-nav"><button className="nav-button" onClick={onPrevious} disabled={index === 0}><ArrowLeft size={13} /> Previous</button><button className="nav-button" onClick={onNext} disabled={index === total - 1}>Next <ArrowRight size={13} /></button></div></div></div>
    </div>
  </div>;
}

function MemberModal({ activeMember, onSelect, onClose }: { activeMember: FamilyMember; onSelect: (member: FamilyMember) => void; onClose: () => void }) {
  return <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Preview family member" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}><div className="member-modal"><button className="modal-close" onClick={onClose} aria-label="Close member picker"><X size={16} /></button><div className="eyebrow">Preview mode</div><h2>Who is looking?</h2><p>Switching members only changes the preview identity. The albums stay shared with the whole family.</p><div className="member-options">{members.map(member => <button key={member.name} className="member-option" onClick={() => { onSelect(member); onClose(); }}><Avatar member={member} large /><span><strong>{member.name}</strong><small>{member.name === activeMember.name ? "Currently viewing" : member.role}</small></span></button>)}</div></div></div>;
}

export default function Home() {
  const [selectedAlbum, setSelectedAlbum] = useState<Album | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<Photo | null>(null);
  const [activeMember, setActiveMember] = useState(members[0]);
  const [memberPickerOpen, setMemberPickerOpen] = useState(false);
  const selectedIndex = selectedAlbum && selectedPhoto ? selectedAlbum.photos.findIndex(photo => photo.id === selectedPhoto.id) : -1;

  const openAlbum = (album: Album) => { setSelectedAlbum(album); setSelectedPhoto(null); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const closeAlbum = () => { setSelectedAlbum(null); setSelectedPhoto(null); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const movePhoto = (direction: number) => { if (!selectedAlbum || selectedIndex < 0) return; const next = selectedAlbum.photos[selectedIndex + direction]; if (next) setSelectedPhoto(next); };

  return <div className="page-shell"><Header activeMember={activeMember} onMemberClick={() => setMemberPickerOpen(true)} onHome={closeAlbum} />{selectedAlbum ? <DetailView album={selectedAlbum} onBack={closeAlbum} onPhoto={setSelectedPhoto} /> : <HomeView onOpenAlbum={openAlbum} onMemberClick={() => setMemberPickerOpen(true)} />}{selectedPhoto && selectedAlbum && <PhotoModal photo={selectedPhoto} index={selectedIndex} total={selectedAlbum.photos.length} onClose={() => setSelectedPhoto(null)} onPrevious={() => movePhoto(-1)} onNext={() => movePhoto(1)} />}{memberPickerOpen && <MemberModal activeMember={activeMember} onSelect={setActiveMember} onClose={() => setMemberPickerOpen(false)} />}</div>;
}

# Component structure and contracts

## Page and route structure

The current app exposes one route in `source/client/public/manus-routes.json`:

```text
/  → Home page / collection view
/404 → starter not-found page
```

`source/client/src/App.tsx` wraps the router in `ErrorBoundary`, `ThemeProvider`, `TooltipProvider`, and `Toaster`. The existing `main.tsx` provides the tRPC and React Query providers from the starter. The current Family Photo Memory page itself is mock-data driven and does not call an API.

## Home / collection hierarchy

```text
App
└── ErrorBoundary
    └── ThemeProvider
        └── TooltipProvider
            └── Toaster
            └── Router
                └── Home
                    ├── Header
                    │   ├── Brand button
                    │   ├── All memories button
                    │   └── Member chip
                    ├── HomeView
                    │   ├── Hero
                    │   │   ├── archive kicker
                    │   │   ├── H1 and supporting copy
                    │   │   └── Browse / collection actions
                    │   └── content-shell
                    │       ├── collection heading
                    │       ├── year filter row
                    │       ├── Search field
                    │       ├── album-list
                    │       │   └── AlbumCard × N
                    │       └── FamilyAside
                    │           ├── family member list
                    │           ├── private-by-default note
                    │           └── member preview button
                    └── MemberModal (conditional)
```

## Album detail hierarchy

Selecting an `AlbumCard` replaces the home content with `DetailView` in the same route and keeps `Header` visible.

```text
Header
DetailView
├── Back to all memories
├── detail-header
│   ├── date/location kicker
│   ├── album H1
│   ├── album story
│   └── detail-stats
│       ├── Album year
│       ├── Photographs
│       └── Shared by
├── gallery-head
└── gallery
    └── photo-tile × N
        └── image + hover caption
```

Selecting a photo adds `PhotoModal` above the detail view. `PhotoModal` has a close button, contain-fit image, caption/date copy, family visibility note, and Previous/Next controls. The current index is shown as `Memory NN / NN`.

## Family member switcher

`MemberModal` is conditional and is opened from the header chip or the FamilyAside button. It lists every mock family member and marks the active one as “Currently viewing”. Switching the member changes only the preview identity; all albums remain visible.

## Data contracts

The types currently live in `source/client/src/pages/Home.tsx` and can be moved to a shared model when the backend is connected.

```ts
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
```

## Component props

```ts
HeaderProps = {
  activeMember: FamilyMember;
  onMemberClick: () => void;
  onHome: () => void;
}

HeroProps = { onBrowse: () => void }

FamilyAsideProps = { onMemberClick: () => void }

AlbumCardProps = {
  album: Album;
  onOpen: () => void;
}

HomeViewProps = {
  onOpenAlbum: (album: Album) => void;
  onMemberClick: () => void;
}

DetailViewProps = {
  album: Album;
  onBack: () => void;
  onPhoto: (photo: Photo) => void;
}

PhotoModalProps = {
  photo: Photo;
  index: number;
  total: number;
  onClose: () => void;
  onPrevious: () => void;
  onNext: () => void;
}

MemberModalProps = {
  activeMember: FamilyMember;
  onSelect: (member: FamilyMember) => void;
  onClose: () => void;
}
```

## Backend mapping boundary

For Joyfulnest, `FamilyMember` should map to a family-member record. `Album` should map to an album record containing family ID, Drive folder ID, title, story, date, location, cover photo reference, visibility, and display order. `Photo` should map to a photo record containing album ID, Drive file ID, proxy/signed URL, caption, alt text, capture date, and display order. The current UI does not assume a specific backend URL or authentication provider.

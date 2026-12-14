import {test} from "node:test";
import assert from "node:assert/strict";
import {chooseFeaturedMemory} from "./featured-memory.js";
const today="2026-12-14";
const cases=[
  [
    "anniversary",
    [
      {
        "id": "old",
        "coverId": "old-photo",
        "createdAt": "2024-01-01",
        "latestPhotoAt": "2024-01-01"
      },
      {
        "id": "fresh",
        "coverId": "fresh-photo",
        "createdAt": "2026-12-12",
        "latestPhotoAt": "2024-01-01"
      },
      {
        "id": "ann",
        "coverId": "ann-photo",
        "createdAt": "2024-01-01",
        "latestPhotoAt": "2024-01-01",
        "momentDate": "2023-12-14"
      }
    ],
    [],
    [],
    "ann"
  ],
  [
    "linked occasion",
    [
      {
        "id": "old",
        "coverId": "old-photo",
        "createdAt": "2024-01-01",
        "latestPhotoAt": "2024-01-01"
      },
      {
        "id": "fresh",
        "coverId": "fresh-photo",
        "createdAt": "2026-12-12",
        "latestPhotoAt": "2024-01-01"
      }
    ],
    [],
    [
      "old"
    ],
    "old"
  ],
  [
    "new album",
    [
      {
        "id": "old",
        "coverId": "old-photo",
        "createdAt": "2024-01-01",
        "latestPhotoAt": "2024-01-01"
      },
      {
        "id": "fresh",
        "coverId": "fresh-photo",
        "createdAt": "2026-12-12",
        "latestPhotoAt": "2024-01-01"
      },
      {
        "id": "updated",
        "coverId": "updated-photo",
        "createdAt": "2024-01-01",
        "latestPhotoAt": "2026-12-13"
      }
    ],
    [],
    [],
    "fresh"
  ],
  [
    "new photos",
    [
      {
        "id": "old",
        "coverId": "old-photo",
        "createdAt": "2024-01-01",
        "latestPhotoAt": "2024-01-01"
      },
      {
        "id": "updated",
        "coverId": "updated-photo",
        "createdAt": "2024-01-01",
        "latestPhotoAt": "2026-12-13"
      }
    ],
    [],
    [],
    "updated"
  ],
  [
    "daily fixed",
    [
      {
        "id": "old",
        "coverId": "old-photo",
        "createdAt": "2024-01-01",
        "latestPhotoAt": "2024-01-01"
      },
      {
        "id": "fresh",
        "coverId": "fresh-photo",
        "createdAt": "2026-12-12",
        "latestPhotoAt": "2024-01-01"
      }
    ],
    [
      {
        "day": "2026-12-14",
        "albumId": "old"
      }
    ],
    [],
    "old"
  ],
  [
    "avoid yesterday",
    [
      {
        "id": "old",
        "coverId": "old-photo",
        "createdAt": "2024-01-01",
        "latestPhotoAt": "2024-01-01"
      },
      {
        "id": "fresh",
        "coverId": "fresh-photo",
        "createdAt": "2026-12-12",
        "latestPhotoAt": "2024-01-01"
      }
    ],
    [
      {
        "day": "2026-12-13",
        "albumId": "fresh"
      }
    ],
    [],
    "old"
  ],
  [
    "oldest unseen",
    [
      {
        "id": "old",
        "coverId": "old-photo",
        "createdAt": "2024-01-01",
        "latestPhotoAt": "2024-01-01"
      },
      {
        "id": "other",
        "coverId": "other-photo",
        "createdAt": "2024-01-01",
        "latestPhotoAt": "2024-01-01"
      }
    ],
    [
      {
        "day": "2026-12-01",
        "albumId": "old"
      }
    ],
    [],
    "other"
  ],
  [
    "empty",
    [
      {
        "id": "bad",
        "coverId": null,
        "createdAt": "2024-01-01",
        "latestPhotoAt": "2024-01-01"
      }
    ],
    [],
    [],
    null
  ]
];
for(const [name,albums,history,occasion,want] of cases)test(name,()=>assert.equal(chooseFeaturedMemory(albums,today,history,occasion)?.id,want??undefined));

for(const type of ["birthday","anniversary"])test(type+" label overrides generic on-this-day caption",()=>assert.equal(chooseFeaturedMemory([{id:"a",coverId:"p",momentDate:"2024-12-14"}],today,[],[{id:"a",type}]).featuredLabel,type));

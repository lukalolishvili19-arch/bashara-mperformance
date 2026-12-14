# Backend wiring guide (Bashara admin)

The public site and `/admin` talk only through `js/data-adapter.js`.  
To connect a real backend later:

1. Implement the **remote** methods in `js/data-adapter.js` (already stubbed with TODOs).
2. Set `ADAPTER: 'remote'` in **`config.js`** (only file you need to switch).
3. Do **not** put API secrets or service-role keys in frontend code.

Local mode (`ADAPTER: 'local'`) reads `data/content.json`, stores admin edits in `localStorage`, and stores uploaded blobs in IndexedDB. Admin opens **without a password** while `REQUIRE_AUTH: false` in `config.js`.

---

## Data schema

### `services`

| Field | Type | Notes |
|---|---|---|
| `id` | string | Primary key |
| `title` | string | e.g. Stage 1, xHP |
| `description` | string | Short subtitle |
| `price` | number \| null | Null = no public price |
| `currency` | string | Default `GEL` (seed priced items use `USD` as shown on the site) |
| `sort_order` | number | Ascending |
| `is_visible` | boolean | Public site shows only `true` |
| `bullets` | string[] (optional) | Feature list for service cards |
| `anchor` | string (optional) | HTML id / deep link |

### `projects` (completed cars / შესრულებული სამუშაოები)

| Field | Type | Notes |
|---|---|---|
| `id` | string | Primary key |
| `car_make` | string | e.g. BMW |
| `car_model` | string | e.g. X5 M |
| `year` | number \| null | |
| `title` | string | Card title |
| `description` | string | Short text |
| `work_done` | string[] | List of work items |
| `cover_image` | string \| null | Public URL or storage path |
| `gallery` | string[] | Image URLs |
| `video` | string \| null | Video URL |
| `is_published` | boolean | Public only when `true` |
| `sort_order` | number | Ascending |
| `created_at` | ISO string | |

Optional display fields already used on the site: `chassis`, `series`, `engine`, `stage`, `verified`, `hpStock`, `hpTuned`, `t0_100`, `t100_200`, `quarterMile`.

### `media` (library index)

| Field | Type | Notes |
|---|---|---|
| `id` | string | |
| `url` | string | Public URL after upload |
| `name` | string | Original filename |
| `type` | MIME | |
| `size` | number | bytes |
| `kind` | `image` \| `video` \| `file` | |
| `created_at` | ISO string | |

---

## What the backend must provide

### Auth
- Admin login / logout / session check.
- Only authenticated admins may write.
- Public visitors: read-only published/visible content.

### Tables (or equivalent collections)
- `services`
- `projects`
- `media` (metadata); file bytes in object storage

### File storage
- Image upload (prefer WebP; client already resizes to ~1920px).
- Video upload with a size limit (see `MAX_VIDEO_BYTES` in `config.js`).
- Public read URLs for published media.
- Delete removes storage object + DB row.

### Access rules (read-public / write-admin)

**Public (anonymous)**
- `SELECT` services where `is_visible = true`
- `SELECT` projects where `is_published = true`
- Read media URLs that are referenced by published content

**Admin (authenticated)**
- Full CRUD on `services`, `projects`, `media`
- Upload / delete files

### Adapter methods to implement

```
getServices, saveService, deleteService
getProjects, saveProject, deleteProject
uploadMedia, deleteMedia
login, logout, getSession
```

Optional helpers used by the admin UI in local mode: `exportJson`, `importJson`, `resetLocal`, `getMediaLibrary`, `resolveUrl`.

---

## Switch checklist

1. Fill in `remoteAdapter` TODOs in `js/data-adapter.js`.
2. Point env/base URL from `config.js` if needed (add `API_BASE` there — do not hardcode secrets).
3. Set `ADAPTER: 'remote'`.
4. Set `REQUIRE_AUTH: true` once remote login works.
5. Smoke-test: public prices + projects load; admin login/write; media upload.

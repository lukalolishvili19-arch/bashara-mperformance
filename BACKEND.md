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
| `number` | string (optional) | Display number on cards (e.g. `01`); empty = auto |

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
| `images` | `{src, alt}[]` | Project gallery (images only; JPG/PNG/WEBP) |
| `cover` | number | Index into `images` for card cover (default `0`) |
| `is_published` | boolean | Public only when `true` |

> Legacy `cover_image` / `gallery` / `video` are migrated on load: images kept, video dropped. Projects are **image-only**.
| `sort_order` | number | Ascending |
| `created_at` | ISO string | |

Optional display fields already used on the site: `chassis`, `series`, `engine`, `stage` (`1`|`2`|`3`|`"individual"`), `verified`, `hpStock`, `hpTuned` (ცხ.ძ. სტოკი → ტიუნინგი), `t0_100`, `t100_200`, `quarterMile`.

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

### `categories`

| Field | Type | Notes |
|---|---|---|
| `id` | string | Primary key (default ids match service cards: `engine-tuning`, …) |
| `number` | string | Optional display number |
| `title` | string | |
| `subtitle` | string | |
| `parent_id` | string \| null | Sub-category parent (e.g. `cooling-system` → `bmw-service`) |
| `sort_order` | number | |
| `is_visible` | boolean | |

### `guides`

| Field | Type | Notes |
|---|---|---|
| `id` | string | |
| `title` | string | |
| `engine_codes` | string[] | e.g. N55, B58 |
| `generations` | string[] | `E` \| `F` \| `G` |
| `chassis` | string[] | |
| `category` | string | Human label |
| `category_id` | string | FK → categories |
| `section_id` | string | Top section id (often parent category) |
| `summary` | string | |
| `tools` | string[] | |
| `steps` | string[] \| `{text, media[]}[]` | Both shapes supported |
| `warnings` | string[] | |
| `checks` | string[] | |
| `media` | `{url, kind, caption?}[]` | |
| `sources` | `{title, url}[]` | |
| `body` | string (HTML) | Optional rich text; sanitize on save/render |
| `is_published` | boolean | |
| `sort_order` | number | |

### `posts` (ინფორმაცია / სიახლეები)

| Field | Type | Notes |
|---|---|---|
| `id` | string | |
| `title` | string | |
| `category_id` | string \| null | |
| `body` | string (HTML) | Sanitized rich text |
| `excerpt` | string | |
| `cover_image` | string \| null | |
| `gallery` | string[] | |
| `video` | string \| null | |
| `tags` | string[] | |
| `generations` | string[] | |
| `engine_codes` | string[] | |
| `is_published` | boolean | |
| `sort_order` | number | |
| `created_at` / `updated_at` | ISO string | |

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
- `categories`
- `guides`
- `posts`

### File storage
- Image upload (prefer WebP; client already resizes to ~1920px).
- Video upload with a size limit (see `MAX_VIDEO_BYTES` in `config.js`).
- Public read URLs for published media.
- Delete removes storage object + DB row and clears refs in projects, guides (incl. step media / body), and posts.

### Access rules (read-public / write-admin)

**Public (anonymous)**
- `SELECT` services where `is_visible = true`
- `SELECT` projects where `is_published = true`
- `SELECT` categories where `is_visible = true`
- `SELECT` guides / posts where `is_published = true`
- Read media URLs that are referenced by published content

**Admin (authenticated)**
- Full CRUD on `services`, `projects`, `media`, `categories`, `guides`, `posts`
- Upload / delete files
- Deleting a category must reassign or unassign child items (`moveTo` option), not cascade-delete content

### Adapter methods to implement

```
getServices, saveService, deleteService
getProjects, saveProject, deleteProject
uploadMedia, deleteMedia, getMediaLibrary, resolveUrl
getCategories, saveCategory, deleteCategory
getGuides, saveGuide, deleteGuide
getPosts, savePost, deletePost
login, logout, getSession
```

Optional helpers used by the admin UI in local mode: `exportJson`, `importJson`, `resetLocal`.

---

## Switch checklist

1. Fill in `remoteAdapter` TODOs in `js/data-adapter.js`.
2. Point env/base URL from `config.js` if needed (add `API_BASE` there — do not hardcode secrets).
3. Set `ADAPTER: 'remote'`.
4. Set `REQUIRE_AUTH: true` once remote login works.
5. Smoke-test: public prices + projects load; admin login/write; media upload.

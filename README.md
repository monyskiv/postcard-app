# Колекція поштівок Самбора · Sambir Postcard Collection

Full-stack scaffold: Spring Boot backend (`/backend`) + React/Vite frontend (`/frontend`), backed by Postgres in Docker.

## Live Deployment

- Frontend: https://postcard-app-one.vercel.app
- Backend: https://postcard-app-q9hm.onrender.com

The backend is on Render's free tier and may take 30–60s to wake up on the first request after a period of inactivity.

## Prerequisites

- Java 25
- Maven (or use the included `./mvnw` wrapper)
- Node.js 20+
- Docker (with Compose)

## 1. Start the database

```bash
docker compose up -d
```

Starts a local Postgres 16 instance on `localhost:5432` (db `postcards`, user/password `postcards`).

## 2. Start the backend

```bash
cd backend
./mvnw spring-boot:run
```

Runs on `http://localhost:8080`. Connection settings are read from `DB_URL`, `DB_USER`, `DB_PASSWORD` env vars, defaulting to the local Docker Postgres above (see `src/main/resources/application.yml`).

**SQL logging:** off by default, so production logs stay readable. To print every SQL statement Hibernate runs while debugging locally, set `SHOW_SQL=true` — e.g. `SHOW_SQL=true ./mvnw spring-boot:run`, or add it to `backend/.env` if your run setup loads that file. Leave it unset in production.

**Production:** `DB_URL`/`DB_USER`/`DB_PASSWORD` should come from a [Neon](https://neon.tech) project, not Render's own Postgres (see the spec's Hosting Plan). Paste Neon's connection string directly into `DB_URL` as given — `postgresql://user:password@ep-xxxx.region.aws.neon.tech/dbname?sslmode=require` — there's no need to reformat it into a `jdbc:` URL or split out the credentials yourself; `NeonDatabaseUrlEnvironmentPostProcessor` does that at startup. `DB_USER`/`DB_PASSWORD` can be left unset in that case, since the credentials embedded in the URL take precedence.

**Deploying to Render:** Render has no native Java/JVM runtime, so this backend must be deployed as a **Docker** web service there, not Render's buildpack/native-runtime path (which only supports its predefined language runtimes — Node, Python, Ruby, Go, etc. — none of which is Java). `backend/Dockerfile` is a multi-stage build: a JDK + Maven-wrapper stage compiles the jar, and the final image is JRE-only (no JDK/Maven shipped). Point Render's service at this Dockerfile with `backend/` as the build context, and set the service's port to `8080` to match `EXPOSE 8080` in the Dockerfile. Verify locally before deploying:

```bash
docker build -t postcard-backend backend/
docker run -p 8080:8080 --env-file backend/.env postcard-backend
curl http://localhost:8080/api/health
# {"status":"ok"}
```

### Admin accounts

The live site has a single admin account, managed directly in the database — there are no admin env vars or registration flow. To change the password or add another admin:

1. Generate a bcrypt hash locally (you'll be prompted for the password):

   ```bash
   htpasswd -nBC 10 "" | tr -d ':\n'
   ```

2. Update the existing row, or insert a new one, in the `admins` table:

   ```sql
   UPDATE admins SET password_hash = '<bcrypt-hash>' WHERE email = '<admin-email>';

   INSERT INTO admins (id, email, password_hash, created_at)
   VALUES (gen_random_uuid(), '<admin-email>', '<bcrypt-hash>', now());
   ```

**Local dev** uses the accounts created by the initial admin-seeding Flyway migration, `backend/src/main/java/db/migration/V4__SeedAdminAccounts.java` — see that file for the local-dev logins. On a fresh database it seeds two admins, from `ADMIN1_EMAIL`/`ADMIN1_PASSWORD` and `ADMIN2_EMAIL`/`ADMIN2_PASSWORD` if set, otherwise from placeholder defaults.

> **Warning:** if the production database is ever recreated, V4 runs again and re-seeds those placeholder admins. Either change the admin credentials immediately afterwards (and delete the second admin row), or set `ADMIN1_*` and `ADMIN2_*` env vars in Render before the first deploy against the new database.

Verify:

```bash
curl http://localhost:8080/api/health
# {"status":"ok"}
```

## 3. Start the frontend

```bash
cd frontend
cp .env.example .env   # already provided for local dev, edit if needed
npm install
npm run dev
```

Runs on `http://localhost:5173`.

## 4. Verify end to end

Open `http://localhost:5173` in a browser. The homepage fetches `GET /api/postcards` from the backend and renders the results as a grid — see "Browse page" below for what to expect and how to test it with real data.

## Admin authentication

`GET` endpoints under `/api/postcards` stay public. Creating, updating, or deleting a postcard requires a JWT obtained by logging in as the admin account (see "Admin accounts" above).

The signing secret is read from the `JWT_SECRET` env var (see `backend/.env.example`); if unset, an insecure development-only default is used (see `application.yml`) — always set a real value before any real deployment. Tokens expire after 24 hours.

**1. Log in to get a token** (substitute your admin credentials):

```bash
curl -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"<admin-email>","password":"<admin-password>"}'
# {"token":"eyJhbGciOiJIUzI1NiJ9...."}
```

A wrong password or unknown email returns `401 Unauthorized`.

**2. Use the token to call a protected endpoint** — save it to a variable and pass it as a Bearer token:

```bash
TOKEN=$(curl -s -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"<admin-email>","password":"<admin-password>"}' | jq -r .token)

curl -X POST http://localhost:8080/api/postcards \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Greetings from Odesa",
    "year": 1928,
    "author": "Unknown",
    "description": "A view of the opera house.",
    "color": "BLACK_AND_WHITE",
    "location": "Odesa, Ukraine",
    "frontImageUrl": "https://example.com/odesa-front.jpg"
  }'
# 201 Created with the new postcard
```

Omitting the `Authorization` header, or sending a malformed/expired/invalid token, returns `401 Unauthorized` without reaching the controller. `PUT /api/postcards/{id}` and `DELETE /api/postcards/{id}` work the same way — same header, no token required for `GET`.

## Image upload (Cloudflare R2)

`POST /api/postcards/{id}/images` uploads a postcard's image (a single scan of the front and back together) to Cloudflare R2 and updates `frontImageUrl` with the resulting public URL. It's admin-only, same as the other mutating postcard endpoints.

Configure R2 via env vars (see `backend/.env.example`):

- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` — used to build the S3 client and authenticate with R2's S3-compatible API.
- `R2_BUCKET_NAME` — the target bucket.
- `R2_PUBLIC_BASE_URL` — the hostname images are actually served from. R2's S3 API endpoint (built from `R2_ACCOUNT_ID`) only accepts signed requests, it's not publicly browsable, so this must be either the bucket's "Public Development URL" (`https://pub-<hash>.r2.dev`, enabled per-bucket in the Cloudflare dashboard) or a custom domain you've attached to the bucket. This is concatenated with the object key to build the URL stored on the postcard.

Without real values, the app still starts (using non-functional placeholders), but any upload attempt will fail when it actually calls R2.

Uploads are validated (JPEG/PNG/WEBP only, 10MB max per file) and go through resize → watermark → compress before upload: always re-encoded as JPEG, resized so width never exceeds 1600px (aspect ratio preserved, keeps R2 storage down per the spec's free-tier budgeting), then watermarked. No unwatermarked copy is ever stored — the watermark is baked into the pixels before the image is uploaded, so it can't be stripped by viewing/saving the file.

The watermark is a semi-transparent, repeating diagonal text pattern (tiled across the whole image, not a single corner) so it can't be defeated by cropping. Text defaults to "Ukrainian Postcards", read from `app.image.watermark-text` in `application.yml` (overridable via the `WATERMARK_TEXT` env var) — change it there rather than hardcoding it anywhere else; it's expected to change.

**1. Create a postcard and log in** (or reuse an existing postcard's id):

```bash
TOKEN=$(curl -s -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"<admin-email>","password":"<admin-password>"}' | jq -r .token)

ID=$(curl -s -X POST http://localhost:8080/api/postcards \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Test","author":"Unknown","description":"...","color":"COLOR","location":"Kyiv","frontImageUrl":"https://example.com/placeholder.jpg"}' \
  | jq -r .id)
```

**2. Upload the image** — sent as a single multipart file part named `front`:

```bash
curl -X POST "http://localhost:8080/api/postcards/$ID/images" \
  -H "Authorization: Bearer $TOKEN" \
  -F "front=@/path/to/scan.jpg;type=image/jpeg"
# 200 OK with the updated postcard, frontImageUrl now points at R2
```

Omitting the token returns `401`. An unsupported content type, an oversized file, or a request without a `front` file returns `400` with a JSON body like `{"message":"..."}`.

**3. Verify the image actually landed in the bucket** — the response's `frontImageUrl` should load directly in a browser or via curl (this fetches straight from `R2_PUBLIC_BASE_URL`, not through the backend):

```bash
curl -I "$(curl -s http://localhost:8080/api/postcards/$ID | jq -r .frontImageUrl)"
# HTTP/1.1 200, content-type: image/jpeg
```

You can also check the Cloudflare dashboard (R2 → your bucket) and look for an object under `postcards/<id>/`, or list it with any S3-compatible client pointed at `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com` using your `R2_ACCESS_KEY_ID`/`R2_SECRET_ACCESS_KEY`.

**4. Visually confirm the watermark** — open the `frontImageUrl` from the response directly in a browser (or reuse the same URL from step 3):

```bash
curl -s http://localhost:8080/api/postcards/$ID | jq -r .frontImageUrl
# paste the printed URL into a browser
```

You should see "Ukrainian Postcards" repeated diagonally across the image, semi-transparent and legible over both light and dark areas of the photo, without hiding the postcard itself.

**5. Deleting a postcard also deletes its image from R2** — `DELETE /api/postcards/{id}` removes the image object from the bucket before removing the DB row (a postcard whose images were never uploaded — still pointing at some other URL — deletes cleanly too, nothing to remove). Confirm the image is actually gone with a `HEAD` request before and after:

```bash
FRONT_URL=$(curl -s http://localhost:8080/api/postcards/$ID | jq -r .frontImageUrl)
curl -I "$FRONT_URL"
# HTTP/1.1 200 before deleting

curl -X DELETE "http://localhost:8080/api/postcards/$ID" -H "Authorization: Bearer $TOKEN"
# 204

curl -I "$FRONT_URL"
# HTTP/1.1 404 — the object is gone from R2, not just the DB row
```

Same thing is visible in the Cloudflare dashboard (R2 → your bucket → `postcards/<id>/`) — the folder should be empty/gone immediately after the delete call.

Re-uploading an image on a postcard that already has one works the same way: the old R2 object is deleted before the new one is stored, so replacing a photo never leaves the previous file behind.

## Browse page

The homepage (`http://localhost:5173/`) fetches `GET /api/postcards` and renders a responsive grid of cards (front image thumbnail, title, year). No new env vars or config — it uses the existing `VITE_API_URL` the frontend already reads for everything else. React Router was added (`react-router-dom`) to support this and the new `/postcards/:id` route.

**To see it with real data**, create a few postcards first (no auth needed to view, but creating them is admin-only — see "Admin authentication" above for getting a token):

```bash
TOKEN=$(curl -s -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"<admin-email>","password":"<admin-password>"}' | jq -r .token)

for i in 1 2 3; do
  curl -s -X POST http://localhost:8080/api/postcards \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -d "{\"title\":\"Sample Postcard $i\",\"year\":$((1900+i)),\"author\":\"Unknown\",\"description\":\"...\",\"color\":\"COLOR\",\"location\":\"City $i\",\"frontImageUrl\":\"https://placehold.co/400x300?text=Postcard+$i\"}" > /dev/null
done
```

Then open `http://localhost:5173/` and check:

- **Grid** — a card per postcard showing the front image, title, and year, reflowing responsively (try resizing the window/narrowing to mobile width).
- **Empty state** — with zero postcards (delete them all via `DELETE /api/postcards/{id}`), the page should show "No postcards yet. Check back soon." rather than a blank screen.
- **Loading state** — briefly visible on first load/page change ("Loading postcards…"); easiest to see on a throttled network (DevTools → Network → Slow 3G) or just watch closely on refresh.
- **Pagination** — 12 postcards per page. Create more than 12 to get a second page; "Previous"/"Next" should enable/disable correctly at the first/last page, and the "Page X of Y" label should update.
- **Card navigation** — clicking a card should go to `/postcards/<id>` and show that postcard's detail page (see "Postcard detail page" below). The URL bar should update (it's a real route, not a modal), and browser back should return to the grid.

## Search

`GET /api/postcards/search?q=...&color=...&year=...&location=...` — all params optional, same paginated response shape as `GET /api/postcards`. `q` matches (case-insensitive, partial) across `title`, `author`, `location`, and `description`; `color`/`year`/`location` are independent exact/partial filters that combine with `q` via AND when several are given. No auth required — it's public like the rest of the read endpoints. No new env vars.

**Backend — curl examples** (using the same sample postcards from "Browse page" above, or create your own):

```bash
# Partial, case-insensitive match — matches "Paris, France" in location
curl -s "http://localhost:8080/api/postcards/search?q=paris" | jq

# Matches free text against description too
curl -s "http://localhost:8080/api/postcards/search?q=eiffel" | jq

# Filter by color only (no text query)
curl -s "http://localhost:8080/api/postcards/search?color=BLACK_AND_WHITE" | jq

# Filter by year only
curl -s "http://localhost:8080/api/postcards/search?year=1950" | jq

# Combine a text query with a filter
curl -s "http://localhost:8080/api/postcards/search?q=ukraine&color=COLOR" | jq

# No params at all - same as GET /api/postcards
curl -s "http://localhost:8080/api/postcards/search" | jq

# No matches - 200 with empty content, not an error
curl -s "http://localhost:8080/api/postcards/search?q=nonexistentxyz" | jq
```

**Frontend** — the search box lives above the grid on the homepage. To confirm debouncing and the empty-results state in the browser:

- Type a query and watch the Network tab (or just watch the grid) — the grid shouldn't update, and no request should fire, until ~300ms after you stop typing. Typing "paris" at a normal pace should produce exactly one request to `/api/postcards/search`, not five.
- While results are showing, the grid replaces the normal browse view entirely (pagination still works, now paginating the search results).
- Type something that matches nothing (e.g. `zzzznomatch`) — you should see "No postcards match your search." (distinct from the "No postcards yet" message shown when the whole collection is empty).
- Clear the search box (or click the input's native × ) — the grid should return to the normal paginated browse view, starting back at page 1.

## Postcard detail page

`/postcards/:id` fetches `GET /api/postcards/{id}` and shows the full front and back images (larger than the grid thumbnails — this is the primary view), plus all metadata: title, year, author, description, color, location. A "← Back to browse" link returns to the homepage. No new env vars.

While building this, fixed a real bug it surfaced: a malformed id (not a valid UUID — e.g. `/postcards/not-a-real-id`) was returning `401 Unauthorized` instead of `400 Bad Request`. The cause: Spring MVC's `MethodArgumentTypeMismatchException` for the bad UUID triggers Boot's internal forward to `/error` to render the error body, and since `/error` wasn't itself listed as `permitAll`, Spring Security re-evaluated that forward as a fresh anonymous request against `anyRequest().authenticated()` and masked the real 400 with its own 401. Fixed by permitting `/error` in `SecurityConfig`, with a regression test (`getPostcard_malformedId_returns400NotUnauthorized`). The frontend treats both 404 (well-formed id, doesn't exist) and 400 (malformed id) as "not found" — a user typing a bad URL shouldn't be able to tell the difference.

**To get a real id to test with**, create a postcard and upload a real image (reusing the same flow from "Image upload" above):

```bash
TOKEN=$(curl -s -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"<admin-email>","password":"<admin-password>"}' | jq -r .token)

ID=$(curl -s -X POST http://localhost:8080/api/postcards \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Greetings from Lviv","year":1932,"author":"Unknown","description":"A hand-tinted view of the old town square.","color":"COLOR","location":"Lviv, Ukraine","frontImageUrl":"placeholder"}' \
  | jq -r .id)

curl -s -X POST "http://localhost:8080/api/postcards/$ID/images" \
  -H "Authorization: Bearer $TOKEN" \
  -F "front=@/path/to/scan.jpg;type=image/jpeg" > /dev/null

echo "http://localhost:5173/postcards/$ID"
```

Then in the browser, check:

- **Valid id** — open the URL printed above (or click any card with a real image from the grid). You should see the image at a reasonable size, the title as a heading, and a metadata block with year/author/color/location, plus the description text below.
- **Loading state** — briefly visible on navigation ("Loading postcard…"); easiest to catch on a throttled network (DevTools → Network → Slow 3G).
- **Well-formed but nonexistent id** — try `http://localhost:5173/postcards/00000000-0000-0000-0000-000000000000` (or any real id you've since deleted). Should show "Postcard not found. It may have been removed." — not a blank page, not a console error.
- **Malformed id** — try `http://localhost:5173/postcards/not-a-real-id`. Same "not found" message (verifies the 400-vs-401 fix above didn't leak through as a raw error).
- **Back to browse** — click the link at the top; should return to the grid at `/`.

## Seeding sample data

`scripts/seed-dummy-data.sh` logs in as an admin, creates 12 made-up postcard records, and uploads a small set of placeholder images (downloaded once from picsum.photos into `~/Desktop/postcard-seed-images`) as each one's image — a quick way to populate the browse grid/search with more than a couple of rows instead of creating postcards one at a time via curl.

Requires `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` (the admin account's login) as env vars; the script exits with an error if either is unset.

**Local use only — never run this against production.** It targets `http://localhost:8080` and creates fake records with placeholder images.

```bash
SEED_ADMIN_EMAIL='<admin-email>' SEED_ADMIN_PASSWORD='<admin-password>' bash scripts/seed-dummy-data.sh
```

## Project structure

```
/backend   Spring Boot 4.1, Java 25, Maven — REST API + Postgres via Spring Data JPA
/frontend  React + Vite + TypeScript
```

Postcard CRUD API secured behind JWT-based admin auth, Cloudflare R2 image upload with resizing/watermarking, dynamic search, a browse grid, a postcard detail page, and an admin dashboard for managing postcards and their images — see the sections above for details on each.

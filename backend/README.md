# NJ Homemade Masala – Backend API

Node.js + Express + MongoDB Atlas (Mongoose). Deploy target: Render.

## Folder structure

```
backend/
├── server.js               Local start (connects DB, listens on PORT)
├── api/index.js            Serverless entry (used on Vercel, optional)
├── package.json
├── vercel.json             (optional, only if deploying on Vercel)
├── .env.example            Template for environment variables (copy to .env)
├── scripts/
│   ├── createAdmin.js      Creates the single super admin (npm run create-admin)
│   └── testDb.js           Checks MONGODB_URI works (npm run test-db)
├── src/
│   ├── app.js              Express app, CORS, security, routes
│   ├── config/db.js        MongoDB connection (reused across requests)
│   ├── models/             Admin, Product, Category, Order, Customer, Image
│   ├── routes/             auth, products, categories, orders, customers, images, admin
│   ├── middleware/         auth (JWT), error handler, rate limit, upload
│   └── utils/validate.js   Input validation (zod)
└── test/api.test.js        Basic tests (no database needed)
```

## Run locally

Requirements: Node.js 18 or newer.

```bash
cd backend
npm install
cp .env.example .env        # Windows: copy .env.example .env
```

Edit `.env`:

- `MONGODB_URI` – Atlas connection string for cluster **NJMasalaCluster**, database **njmasala**:
  `mongodb+srv://<user>:<password>@njmasalacluster.xxxxx.mongodb.net/njmasala?retryWrites=true&w=majority`
  (put the real password in place of `<password>`; URL-encode special characters)
- `JWT_SECRET` – long random string (48+ characters)
- `ADMIN_USERNAME` – admin login name
- `ADMIN_PASSWORD` – strong password (8+ characters)
- `ALLOWED_ORIGINS` – your Vercel site, e.g. `http://localhost:5500,https://njhomemademasala.com`

Then:

```bash
npm run test-db          # confirms the database connection
npm run create-admin     # creates the super admin (run once)
npm run dev              # starts the API on http://localhost:4000
```

Check it works: open `http://localhost:4000/api/health` → `{"ok":true,...}`.

Run the tests (no database needed): `npm test`

## Main API endpoints

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | /api/health | public | health check |
| POST | /api/auth/login | public | admin login, returns a token |
| GET | /api/auth/me | admin | current admin |
| POST | /api/auth/change-password | admin | change admin password |
| GET | /api/products | public | list (search, category, sort, paging) |
| GET | /api/products/:idOrSlug | public | one product |
| GET | /api/products/admin/all | admin | all products incl. disabled |
| POST | /api/products | admin | create product |
| PUT | /api/products/:id | admin | update product |
| DELETE | /api/products/:id | admin | archive product |
| GET/POST/PUT/DELETE | /api/categories… | public read, admin write | categories |
| POST | /api/orders | public | place order (prices and stock checked on server) |
| GET | /api/orders/track | public | track by order number + mobile |
| GET | /api/orders | admin | list orders (filter, search) |
| GET | /api/orders/:id | admin | one order |
| PATCH | /api/orders/:id/status | admin | change status (cancel restores stock) |
| GET | /api/customers | admin | list customers |
| GET | /api/customers/:id | admin | customer + order count + total spent |
| PUT | /api/customers/:id | admin | edit details, notes, block |
| POST | /api/images | admin | upload product photo (JPG/PNG/WEBP, max 4 MB) |
| GET | /api/images/:id | public | serve photo |
| GET | /api/admin/dashboard | admin | totals, pending orders, low stock, sales by day |

Admin routes need the header `Authorization: Bearer <token>` from `/api/auth/login`.

## Security built in

- Credentials only in environment variables (never in code or the frontend).
- Passwords stored as bcrypt hashes. Login locks for 15 minutes after 5 wrong tries, and is rate-limited.
- JWT sessions (default 8 hours). Helmet security headers. CORS limited to `ALLOWED_ORIGINS`.
- Prices and stock are always read from the database when an order is placed.
- Errors never show stack traces or database details to visitors.

## Deploy to Render

1. Push the `backend/` folder to a GitHub repository (it must not contain `.env` or `node_modules`; `.gitignore` already covers them).
2. Render → **New → Web Service** → connect the repository.
3. Settings: Runtime **Node**, Build command `npm install`, Start command `npm start`, Instance type Free (or paid for always-on).
4. Environment → add the variables from `.env.example` (real values only in Render, never in GitHub).
5. After deploy, open `https://<your-service>.onrender.com/api/health`.
6. In Render shell run `npm run create-admin` once.
7. Add your Vercel domain to `ALLOWED_ORIGINS` and redeploy.

Atlas: Network Access must allow Render (for a start, `0.0.0.0/0`; tighten later).

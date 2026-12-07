# Appointment Booking System API

REST API where users register, log in, browse free slots and book / update / cancel appointments.
**Stack:** Bun (or Node) · Express 5 · TypeScript · MongoDB · Mongoose · JWT · bcrypt (bcryptjs) · zod · Postman

## 1. Run it (step by step)

```bash
# 1. install packages
bun install            # or: npm install

# 2. create your .env
cp .env.example .env   # Windows: copy .env.example .env
```

Open `.env` and set:

| Variable | What to put |
| --- | --- |
| `MONGO_URI` | Local MongoDB (Compass): `mongodb://127.0.0.1:27017/appointment_booking` — or your Atlas string (replace `<db_password>`, keep the db name before `?`, allow your IP in Atlas > Network Access) |
| `JWT_SECRET` | Any long random string |
| `TIMEZONE_OFFSET_MINUTES` | `330` for India (IST) |

```bash
# 3. start the server
bun run dev            # auto-restarts on save (or: bun run start)
```

You should see:

```
Mongodb is connected successfully
Database indexes are ready
Server running on port 8000
```

Using npm/Node instead of Bun: `npm i -D tsx`, then run `npx tsx src/server.ts`.

Open MongoDB Compass, connect with the same `MONGO_URI`, and you will see the `appointment_booking` database with `users` and `appointments` collections after your first requests.

## 2. Test with Postman

1. Postman > **Import** > choose `Appointment_Booking_API.postman_collection.json`.
2. Make sure the server is running.
3. Click the collection > **Run** > **Run Appointment Booking System API**.
4. Every request has automated tests (success and failure cases). Screenshot the result page: that is your "Postman collection with test results".

The first request creates fresh users and a random future date, so you can run the collection again and again.

### Prove "no double booking" with simultaneous requests

```bash
bun run test:race
```

8 different users book the same date and time at the same instant. Expected output: one `201` and seven `409`, then `PASS`.

## 3. Endpoints

All paths start with `/api`. Protected routes need `Authorization: Bearer <token>`.

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| POST | `/api/auth/signup` | Public | Register (name, email, password, optional phone) |
| POST | `/api/auth/login` | Public | Log in, returns a JWT |
| GET | `/api/auth/profile` | Protected | Logged-in user's profile |
| GET | `/api/appointments` | Protected | My appointments (`?status=Pending` optional) |
| POST | `/api/appointments` | Protected | Book: `{ title, notes?, date: "YYYY-MM-DD", time: "HH:mm" }` |
| GET | `/api/appointments/available-slots?date=YYYY-MM-DD` | Protected | Free slots for a day (default: today) |
| GET | `/api/appointments/:id` | Protected | One of my appointments |
| PUT | `/api/appointments/:id` | Protected | Update title / notes / date / time (only Pending or Confirmed) |
| PATCH | `/api/appointments/:id/cancel` | Protected | Cancel (status becomes Cancelled, slot is freed) |

Success responses look like `{ "success": true, "data": ... }`. Errors always look like `{ "success": false, "message": "..." }`.

## 4. Folder structure

```
src/
  config/        env.ts (reads .env), db.ts (Mongo connection)
  routes/        auth.routes.ts, appointment.routes.ts   -> URL to controller
  controllers/   auth.controller.ts, appointment.controller.ts   -> request logic
  models/        user.model.ts, appointment.model.ts     -> Mongoose schemas
  middleware/    middleware.ts (logger + checkToken), validate.ts, error.ts
  utils/         AppError.ts, dateTime.ts
  app.ts         builds the Express app
  server.ts      connects to MongoDB, then starts listening
scripts/concurrency-test.ts
```

## 5. Request flow (explain this in your review)

Example: `POST /api/appointments`

1. **app.ts**: `express.json()` turns the JSON body into `req.body`; `logger` prints the request.
2. **appointment.routes.ts**: URL `/api/appointments` matches the router; `checkToken` verifies the JWT and puts the user id in `req.userId` (no token = 401); `validateBody(createSchema)` checks title/date/time (bad input = 400).
3. **appointment.controller.ts** `createAppointment`: checks the time is a real slot and not in the past, then calls the model.
4. **appointment.model.ts**: Mongoose inserts the document into MongoDB. The unique index decides whether the slot is free.
5. Response goes back as JSON. Any thrown error goes to **error.ts**, which sends one consistent error format.

## 6. How double booking is prevented

`appointment.model.ts` defines a **unique index on `{ date, time }` that only applies while `isActive` is true** (status Pending or Confirmed). MongoDB checks this atomically, so when two requests arrive together, only one insert wins; the other gets error code `11000`, which `error.ts` turns into `409 Conflict`. Cancelled or Completed appointments are outside the index, so a cancelled slot can be booked again. Updates (moving an appointment to another slot) go through the same index.

## 7. Business rules used

- Slots: every 30 minutes, 09:00 to 17:00 (last slot 16:30). Change in `.env`.
- Date format `YYYY-MM-DD` (must be a real date), time `HH:mm` (24h), interpreted in your timezone.
- No past bookings, and no moving a booking into the past.
- New bookings start as **Pending**. Only Pending/Confirmed bookings can be updated or cancelled.
- When an appointment's time has passed it is automatically marked **Completed**.
- Another user's appointment returns `403`; an unknown id returns `404`; a malformed id returns `400`.
- Passwords are hashed with bcrypt (10 rounds) and never returned by the API.

# Campus Ride Backend

FastAPI backend for Campus Ride, built with Python 3.14, SQLAlchemy, Alembic, and SQLite/PostgreSQL.

---

## 1. Local Setup & Run Commands (Windows PowerShell)

Run each command one by one in Windows PowerShell:

### Navigate to the backend directory
```powershell
cd backend
```

### Create the Python virtual environment
```powershell
python -m venv .venv
```

### Activate the virtual environment
```powershell
.venv\Scripts\Activate.ps1
```

### Install dependencies
```powershell
pip install -r requirements.txt
```

### Copy the example environment file
```powershell
Copy-Item .env.example -Destination .env
```

### Run database migrations
```powershell
alembic upgrade head
```

### Start the development server
```powershell
uvicorn app.main:app --reload --port 8000
```

---

## 2. Running the Test Suite

To run the complete test suite with pytest:

```powershell
pytest tests
```

To run linter checks with Ruff:

```powershell
ruff check app tests
```

---

## 3. Switching to PostgreSQL

By default, the backend runs on SQLite (`sqlite:///./dev.db`). To switch to a PostgreSQL database (e.g. in staging or production):

1. Install PostgreSQL client drivers:
```powershell
pip install psycopg2-binary
```

2. Update `DATABASE_URL` in your `backend/.env` file:
```env
DATABASE_URL=postgresql://postgres:password@localhost:5432/campus_rides
```

3. Run Alembic migrations against PostgreSQL:
```powershell
alembic upgrade head
```

---

## 4. Email Configuration (Gmail SMTP with App Password)

To send real verification emails via Gmail SMTP using a Google App Password:

1. Generate an App Password in your Google Account:
   - Go to Google Account Security -> 2-Step Verification -> App Passwords.
   - Generate a 16-character App Password for "Mail".

2. Configure the following variables in `backend/.env`:
```env
EMAIL_BACKEND=smtp
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_university_email@gmail.com
SMTP_PASSWORD=your_16_character_app_password
SMTP_FROM=Campus Ride <no-reply@campusride.edu.pk>
```

When `EMAIL_BACKEND=console` is set (default in dev), verification OTPs are printed directly to the server log.

---

## 5. WebSockets & Multi-Worker Production Scaling

The backend exposes real-time WebSocket notifications at:
```
/ws/notifications?token=<accessToken>
```

- When running a single Uvicorn process, connections are managed in-memory via `ConnectionManager`.
- **Note on Multi-Worker Deployment**: If running multiple Uvicorn workers (e.g. `uvicorn --workers 4`) or running multiple server containers behind a load balancer, instances do not share memory. A pub/sub broker like Redis (`redis-py` / Redis Pub/Sub) is required so notifications broadcast from one worker reach WebSockets connected to another worker.

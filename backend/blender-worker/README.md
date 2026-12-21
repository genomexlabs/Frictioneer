# Frictioneer Cloud Headless Blender Worker

CPU-only Dockerized Blender 4.x worker optimized for **Oracle Cloud Always-Free ARM64/x64 VMs** (4 OCPU / 24 GB RAM = \$0/mo).

## Quick Deploy on Oracle VM (Ubuntu 24.04)

```bash
cd backend/blender-worker
docker build -t frictioneer-blender-worker .
docker run -d --name frictioneer-blender --restart unless-stopped \
  -p 8095:8095 \
  -e FRICTIONEER_WORKER_KEY="your-strong-random-secret" \
  -e MAX_CONCURRENT_JOBS=2 \
  frictioneer-blender-worker
```

## Connect to Render Backend (Recommended — Keeps VM Private & Authenticated)
In Render Dashboard → `frictioneer-backend` → Environment:
- `BLENDER_WORKER_URL=http://<oracle-vm-ip>:8095/api/v1/blender/run`
- `BLENDER_WORKER_KEY=your-strong-random-secret`

Frictioneer IDE automatically uses **Local Blender** when installed, and seamlessly falls back to `https://frictioneer-backend.onrender.com/api/v1/blender/run` (authenticated via Firebase ID token) when a user doesn't have Blender installed locally.

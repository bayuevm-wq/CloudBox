# CloudBox: Production-Style Distributed File Storage Platform

CloudBox is a high-performance, production-style distributed file storage platform designed to emulate core mechanics of enterprise services like Dropbox, Google Drive, and Syncthing. 

The platform focuses on backend engineering, networking, horizontal scalability, block-level deduplication, AES-256-GCM encryption at rest, real-time synchronization, and offline-first mobile and web client failovers.

---

## 1. System Architecture Overview

The system consists of five decoupled components collaborating statelessly and asynchronously:

```mermaid
graph TD
    ClientCLI[Python CLI Sync Agent] <-->|HTTP API & WebSockets| MetaServer[Metadata Server]
    WebDashboard[React Web Client] <-->|HTTP API & WebSockets| MetaServer
    AndroidApp[Android Mobile Client] <-->|HTTP API| MetaServer
    
    ClientCLI <-->|HTTP Upload/Download Chunks| Node1[Storage Node 1]
    ClientCLI <-->|HTTP Upload/Download Chunks| Node2[Storage Node 2]
    WebDashboard <-->|HTTP Upload/Download Chunks| Node1
    WebDashboard <-->|HTTP Upload/Download Chunks| Node2
    AndroidApp <-->|HTTP Upload/Download Chunks| Node1
    AndroidApp <-->|HTTP Upload/Download Chunks| Node2

    MetaServer <-->|SQLAlchemy/Postgres| Database[(Coordinator SQL Database)]
```

1. **Metadata Server (Coordinator)**: Act as the central control plane. Manages user registration, JWT authentication, file layouts, chunk-to-node mappings, node registry/heartbeats, and event broadcasts.
2. **Storage Nodes**: Act as the physical data plane. They autonomously register with the coordinator, verify chunk integrity, and perform encryption before saving chunks to local disks.
3. **Real-time Sync Client (CLI)**: Runs as a background daemon on a user's machine, watching folders via `watchdog` to chunk, encrypt, and sync updates automatically.
4. **Web Dashboard**: Modern SaaS web dashboard built with React + Vite, TailwindCSS, Zustand, and Recharts. Includes automatic mock fall-back mechanisms.
5. **Android Mobile Client**: Offline-first client written in Kotlin using Jetpack Compose, Room Cache, WorkManager, and Dagger Hilt.

---

## 2. Technical Design & How It Works

### A. Block-Level Chunking & Deduplication
To optimize storage efficiency and network bandwidth:
1. **Chunking**: When a client uploads a file, it divides the file into contiguous chunks of **1MB**.
2. **Hashing**: Each chunk is hashed using **SHA-256** to generate a unique footprint.
3. **Deduplication Check**: The client sends the list of chunk hashes to the Metadata Server. If a chunk hash already exists in the cluster (from any file uploaded by any user), the coordinator marks it as `"exists"`. The client **skips uploading** that chunk, mapping the file to the existing chunk reference.
4. **Savings**: This allows logical directories to share identical physical storage blocks, reducing storage costs.

### B. AES-256-GCM Encryption-at-Rest
Security is implemented natively on the storage node layer:
- Chunks are uploaded as raw bytes over HTTP.
- Upon receiving a chunk, the Storage Node generates a unique AES key, encrypts the chunk using **AES-256-GCM**, and saves the ciphertext along with the encryption IV.
- When downloading, the node decrypts the chunk on the fly and streams the plaintext back to authenticated clients.

### C. Live Real-Time Synchronization
- The Metadata Server hosts a **WebSocket server**.
- Whenever a file modification (upload, delete, rename) is finalized, the server broadcasts a `SyncEvent` containing the updated file layout.
- Listening clients receive the WebSocket event and immediately align their local file systems.

### D. Offline-First Mobile & Web Strategy
Both the Android Client and React Dashboard feature robust offline-first functionality:
- **Room SQLite Cache**: The Android app acts on Room database queries as the single source of truth. Offline files are rendered immediately.
- **Local Sync Queue**: File operations done offline (deletes, uploads) are queued in local DB items (`local_sync_queue`).
- **WorkManager Scheduling**: A battery-aware periodic WorkManager task (`BackupWorker`) monitors network and power constraints. It wakes up when connected to unmetered Wi-Fi and charging, processing and synchronizing the offline queue.
- **Failover Mock Provider**: If the server is offline, both clients seamlessly load simulated nodes and file states.

---

## 3. Directory Structure

```
Mini-Dropbox/
├── metadata_server/       # FastAPI Metadata coordinator & SQLite database
├── storage_node/          # Flask Storage node service with AES encryption
├── client/                # CLI Synchronizer with Watchdog watcher & WebSocket
├── frontend/              # React + Vite + Zustand web dashboard
├── android/               # Android Mobile Client (Compose + Room + Hilt)
│   ├── app/src/main/java/com/cloudbox/
│   │   ├── data/          # Cache DB, Retrofit APIs, Repository implementations
│   │   ├── domain/        # Business UseCases and File models
│   │   ├── presentation/  # Jetpack Compose Screens & ViewModels (MVVM)
│   │   ├── services/      # Foreground Sync Service for large active transfers
│   │   └── workers/       # Battery-aware WorkManager BackupWorker
├── tests/                 # pytest backend integration tests
└── docker-compose.yml     # Multi-node deployment orchestrator
```

---

## 4. How to Set Up & Run the Platform

### Step 1: Run the Backend Cluster
Make sure Docker is running on your machine, then execute:
```bash
docker-compose up --build
```
This launches:
- **Metadata Server**: `http://localhost:8000`
- **Storage Node 1**: `http://localhost:8001`
- **Storage Node 2**: `http://localhost:8002`

### Step 2: Run the Web Dashboard
Navigate to the frontend folder, install dependencies, and run:
```bash
cd frontend
npm install
npm run dev
```
Open your browser at the address shown (default: `http://localhost:5173`).

### Step 3: Run the CLI Sync Client
Install python dependencies:
```bash
pip install -r requirements.txt
```
Run the client pointing to a local directory:
```bash
py -m client.client_sync --dir ./my_sync_folder --username testuser --password testpassword --register
```
Add or change files inside `./my_sync_folder` to watch them synchronize immediately.

### Step 4: Compile & Build the Android App
Open the `android/` directory in Android Studio. 
- Local network connections in the Android Emulator point to `10.0.2.2:8000` which maps to your localhost development server automatically.
- To check compile tasks via Gradle:
```bash
cd android
./gradlew compileDebugKotlin
```

---

## 5. Test Suite Verification
Run the backend integration test suite to verify coordinator logic, heartbeats, and storage node integrations:
```bash
py -m pytest tests/test_system.py
```
*(All 3 core integration suites pass successfully)*.

from fastapi import FastAPI, Request, Query, HTTPException, status
from fastapi.responses import Response, StreamingResponse
import hashlib
import httpx
import asyncio
import logging
from jose import jwt, JWTError
import io

from storage_node.app.config import settings
from storage_node.app.storage import write_chunk, read_chunk, get_used_space

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger(__name__)

app = FastAPI(
    title=f"Mini-Dropbox Storage Node ({settings.NODE_NAME})",
    description="Encrypted distributed chunk storage node",
    version="1.0.0"
)

# Global variables
node_id = None
cluster_token = None

# Generate self-signed token to represent node to coordinator
def get_cluster_token() -> str:
    global cluster_token
    if not cluster_token:
        # Create token that never expires (or has very long expiration) for node-to-node auth
        payload = {
            "sub": settings.NODE_NAME,
            "role": "storage_node"
        }
        cluster_token = jwt.encode(payload, settings.SHARED_NODE_SECRET, algorithm="HS256")
    return cluster_token

# Verify user-supplied storage tickets
def verify_storage_ticket(token: str, expected_hash: str, expected_op: str):
    try:
        payload = jwt.decode(token, settings.SHARED_NODE_SECRET, algorithms=["HS256"])
        if payload.get("sub") != expected_hash:
            raise HTTPException(status_code=403, detail="Token chunk hash mismatch")
        if payload.get("op") != expected_op:
            raise HTTPException(status_code=403, detail="Unauthorized operation for this token")
        # Note: In docker, urls might be resolve differently (internal vs external name).
        # We can relax node_url match or ensure it matches node url suffix.
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid storage ticket token")

@app.post("/chunks/upload")
async def upload_chunk(request: Request, token: str = Query(...), hash: str = Query(...)):
    # 1. Verify token & operation
    verify_storage_ticket(token, hash, "upload")
    
    # 2. Read raw chunk data from request body
    raw_data = await request.body()
    
    # 3. Verify integrity using SHA-256
    sha256 = hashlib.sha256()
    sha256.update(raw_data)
    actual_hash = sha256.hexdigest()
    
    if actual_hash != hash:
        logger.error(f"Integrity check failed: Expected {hash}, got {actual_hash}")
        raise HTTPException(status_code=400, detail="SHA-256 checksum mismatch")
    
    # 4. Encrypt and write to disk
    try:
        write_chunk(hash, raw_data)
    except Exception as e:
        logger.error(f"Failed to write chunk {hash}: {e}")
        raise HTTPException(status_code=500, detail="Storage write error")

    # 5. Notify Metadata Server that replica is registered
    global node_id
    if node_id:
        asyncio.create_task(register_replica_with_coordinator(hash, len(raw_data)))
        
    return {"status": "success", "hash": hash, "size": len(raw_data)}

@app.get("/chunks/download/{chunk_hash}")
def download_chunk(chunk_hash: str, token: str = Query(...)):
    # 1. Verify token & operation
    verify_storage_ticket(token, chunk_hash, "download")
    
    # 2. Read from disk & decrypt
    try:
        raw_data = read_chunk(chunk_hash)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Chunk not found on this node")
    except Exception as e:
        logger.error(f"Failed to read/decrypt chunk {chunk_hash}: {e}")
        raise HTTPException(status_code=500, detail="Storage read/decryption error")
        
    return Response(content=raw_data, media_type="application/octet-stream")

async def register_replica_with_coordinator(chunk_hash: str, size: int):
    global node_id
    token = get_cluster_token()
    url = f"{settings.COORDINATOR_URL}/storage/register-replica?chunk_hash={chunk_hash}&node_id={node_id}&size={size}&token={token}"
    async with httpx.AsyncClient() as client:
        try:
            r = await client.post(url)
            if r.status_code == 200:
                logger.info(f"Successfully registered chunk replica {chunk_hash} on coordinator.")
            else:
                logger.error(f"Coordinator rejected replica registration: {r.text}")
        except Exception as e:
            logger.error(f"Failed to contact coordinator to register replica: {e}")

# Register and Heartbeat Background Job
async def heartbeat_loop():
    global node_id
    token = get_cluster_token()
    
    while True:
        if node_id is None:
            # Attempt node registration
            logger.info("Registering node with coordinator...")
            async with httpx.AsyncClient() as client:
                try:
                    r = await client.post(
                        f"{settings.COORDINATOR_URL}/storage/register-node?token={token}",
                        json={
                            "name": settings.NODE_NAME,
                            "url": settings.NODE_URL,
                            "capacity_bytes": settings.CAPACITY_BYTES
                        },
                        timeout=5.0
                    )
                    if r.status_code == 200:
                        res = r.json()
                        node_id = res.get("node_id")
                        logger.info(f"Node registered successfully. Assigned ID: {node_id}")
                    else:
                        logger.error(f"Registration failed: {r.status_code} - {r.text}")
                except Exception as e:
                    logger.error(f"Failed to connect to coordinator for registration: {e}")
        else:
            # Node already registered, send heartbeat
            async with httpx.AsyncClient() as client:
                try:
                    r = await client.post(
                        f"{settings.COORDINATOR_URL}/storage/heartbeat?token={token}",
                        json={
                            "node_id": node_id,
                            "used_bytes": get_used_space()
                        },
                        timeout=5.0
                    )
                    if r.status_code != 200:
                        logger.error(f"Heartbeat failed: {r.status_code} - {r.text}")
                        # Re-register if node_id becomes invalid/stale
                        if r.status_code == 404:
                            node_id = None
                except Exception as e:
                    logger.error(f"Failed to send heartbeat to coordinator: {e}")
                    
        # Sleep for 15 seconds before next heartbeat
        await asyncio.sleep(15)

@app.on_event("startup")
def startup_event():
    # Run the registration and heartbeat loop in the background
    asyncio.create_task(heartbeat_loop())
    logger.info(f"Storage Node {settings.NODE_NAME} started up.")

@app.get("/health")
def health():
    return {
        "status": "healthy",
        "node_name": settings.NODE_NAME,
        "used_bytes": get_used_space(),
        "capacity_bytes": settings.CAPACITY_BYTES
    }

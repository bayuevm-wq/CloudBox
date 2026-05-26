from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
import uuid
import datetime
from jose import jwt, JWTError

from metadata_server.app.database import get_db
from metadata_server.app.config import settings
from metadata_server.app.models import User, File, FileVersion, Chunk, ChunkReplica, StorageNode
from metadata_server.app.schemas import StorageNodeRegister, StorageNodeHeartbeat, StorageStats
from metadata_server.app.auth import get_current_user

router = APIRouter(prefix="/storage", tags=["storage"])

# Helper to verify cluster communication (nodes calling coordinator)
def verify_cluster_token(token: str) -> dict:
    try:
        payload = jwt.decode(token, settings.SHARED_NODE_SECRET, algorithms=["HS256"])
        return payload
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid storage node token"
        )

@router.post("/register-node")
def register_node(node_in: StorageNodeRegister, token: str, db: Session = Depends(get_db)):
    verify_cluster_token(token)
    
    # Check if storage node already registered
    node = db.query(StorageNode).filter(StorageNode.name == node_in.name).first()
    if node:
        node.url = node_in.url
        node.capacity_bytes = node_in.capacity_bytes
        node.is_active = True
        node.last_heartbeat = datetime.datetime.utcnow()
    else:
        node = StorageNode(
            id=uuid.uuid4(),
            name=node_in.name,
            url=node_in.url,
            capacity_bytes=node_in.capacity_bytes,
            used_bytes=0,
            is_active=True,
            last_heartbeat=datetime.datetime.utcnow()
        )
        db.add(node)
    
    db.commit()
    db.refresh(node)
    return {"message": f"Storage node {node.name} registered", "node_id": node.id}

@router.post("/heartbeat")
def heartbeat(heartbeat_in: StorageNodeHeartbeat, token: str, db: Session = Depends(get_db)):
    verify_cluster_token(token)
    
    node = db.query(StorageNode).filter(StorageNode.id == heartbeat_in.node_id).first()
    if not node:
        raise HTTPException(status_code=404, detail="Storage node not found")
        
    node.used_bytes = heartbeat_in.used_bytes
    node.is_active = True
    node.last_heartbeat = datetime.datetime.utcnow()
    db.commit()
    
    return {"status": "ok"}

@router.post("/register-replica")
def register_replica(chunk_hash: str, node_id: uuid.UUID, size: int, token: str, db: Session = Depends(get_db)):
    verify_cluster_token(token)
    
    # 1. Verify storage node
    node = db.query(StorageNode).filter(StorageNode.id == node_id).first()
    if not node:
        raise HTTPException(status_code=404, detail="Storage node not registered")
        
    # 2. Check if chunk exists in our registry
    chunk = db.query(Chunk).filter(Chunk.hash == chunk_hash).first()
    if not chunk:
        chunk = Chunk(
            hash=chunk_hash,
            size=size,
            ref_count=0  # Will be incremented when the file is finalized
        )
        db.add(chunk)
        db.flush()
    else:
        # Update size if it was a placeholder
        if chunk.size == 0 and size > 0:
            chunk.size = size
            db.flush()

    # 3. Check if replica already mapped
    replica = db.query(ChunkReplica).filter(
        ChunkReplica.chunk_hash == chunk_hash,
        ChunkReplica.node_id == node_id
    ).first()
    
    if not replica:
        replica = ChunkReplica(
            chunk_hash=chunk_hash,
            node_id=node_id
        )
        db.add(replica)
        db.commit()
    else:
        db.commit()
        
    return {"status": "replica_registered", "chunk": chunk_hash}

@router.get("/stats", response_model=StorageStats)
def get_stats(db: Session = Depends(get_db)):
    # Total Users
    total_users = db.query(User).count()
    
    # Files
    total_files = db.query(File).count()
    active_files = db.query(File).filter(File.is_deleted == False).count()
    deleted_files = db.query(File).filter(File.is_deleted == True).count()
    
    # Chunks and Deduplication Ratio
    # Deduplicated chunks are chunks where ref_count > 1
    total_chunks = db.query(Chunk).count()
    
    # Calculate physical storage vs logical storage
    # Logical storage is the sum(file_version.size)
    # Physical storage is the sum(chunk.size) of chunks that actually have replicas
    physical_bytes = 0
    all_chunks = db.query(Chunk).all()
    for c in all_chunks:
        if c.ref_count > 0:
            physical_bytes += c.size

    # Deduplication counts
    deduplicated_chunks = 0
    for c in all_chunks:
        if c.ref_count > 1:
            deduplicated_chunks += (c.ref_count - 1)

    # Storage nodes
    nodes = db.query(StorageNode).all()
    active_nodes = sum(1 for n in nodes if n.is_active)
    total_capacity = sum(n.capacity_bytes for n in nodes)
    used_space = sum(n.used_bytes for n in nodes)
    
    return StorageStats(
        total_users=total_users,
        total_files=total_files,
        active_files=active_files,
        deleted_files=deleted_files,
        total_chunks=total_chunks,
        deduplicated_chunks=deduplicated_chunks,
        total_physical_storage_bytes=physical_bytes,
        active_nodes=active_nodes,
        used_space_bytes=used_space,
        total_capacity_bytes=total_capacity
    )
